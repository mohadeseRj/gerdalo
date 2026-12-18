<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Media\Models\Media;

final class ReadyCatalogComposition
{
    public function __construct(private readonly RawCatalogInventory $inventory) {}

    public function sourceVariants(ProductModel $source, bool $lock = false): Collection
    {
        $coordinates = $this->inventory->coordinates($source->raw_settings);
        $variants = $source->variants()->where('is_active', true)->where('selection_enabled', true)->whereNotNull('raw_combination_key')->orderBy('id');
        if ($lock) {
            $variants->lockForUpdate();
        }

        return $variants->get()->map(fn (Variant $variant) => ['variant' => $variant] + $coordinates[$variant->raw_combination_key])->keyBy('variant.id');
    }

    public function photos(int $sourceId, bool $lock = false): Collection
    {
        $entries = DB::table('catalog_model_media')->where('product_model_id', $sourceId)->where('kind', 'photo')
            ->orderByDesc('is_default')->orderBy('position')->orderBy('id')->get(['color_key', 'media_id']);
        $media = Media::query()->public()->whereIntegerInRaw('id', $entries->pluck('media_id')->all());
        if ($lock) {
            $media->lockForUpdate();
        }
        $files = $media->get()->keyBy('id');

        return $entries->filter(fn ($row) => $files->has($row->media_id))
            ->groupBy(fn ($row) => $row->color_key ?? '')
            ->map(fn (Collection $rows) => $files[$rows->first()->media_id]);
    }

    public function syncVariants(Product $product, Collection $rows): void
    {
        $modelId = $product->product_model_id;
        $prior = Variant::query()->where('product_model_id', $modelId)->whereNotNull('source_variant_id')->get()->keyBy('source_variant_id');
        $texts = AdminTranslationService::map('variant', $rows->keys()->all());
        foreach ($rows as $sourceId => $row) {
            $source = $row['variant'];
            $variant = $prior->get($sourceId) ?? new Variant;
            $variant->fill([
                'product_model_id' => $modelId, 'sku' => "READY-{$product->id}-$sourceId",
                'price_toman' => $source->price_toman, 'stock' => 0, 'is_active' => true,
                'color' => $source->color, 'size' => $source->size, 'model' => $source->model,
            ]);
            $variant->source_variant_id = $sourceId;
            $variant->color_key = $row['color_key'];
            $variant->selection_enabled = true;
            if ($variant->exists && $variant->isDirty()) {
                $variant->version++;
            }
            $variant->save();
            $translations = [];
            foreach ($texts[$sourceId] ?? [] as $locale => $text) {
                $translations[] = array_intersect_key($text, array_flip(['color', 'size', 'model', 'status', 'published_at'])) + [
                    'entity_type' => 'variant', 'variant_id' => $variant->id, 'locale' => $locale,
                ];
            }
            DB::table('content_translations')->upsert($translations, ['variant_id', 'locale'], ['color', 'size', 'model', 'status', 'published_at']);
        }
        Variant::query()->where('product_model_id', $modelId)->whereNotNull('source_variant_id')->where('selection_enabled', true)
            ->whereIntegerNotInRaw('source_variant_id', $rows->keys()->all())->update(['selection_enabled' => false, 'version' => DB::raw('version + 1')]);
    }

    public function previews(Product $product, DesignVersion $design, Collection $rows, Collection $photos, array $overrides, array $placement, ?string $cover, array &$written): void
    {
        $disk = Storage::disk(config('catalog.images.disk'));
        $manager = new ImageManager(new Driver);
        $colors = $rows->map(fn (array $row) => $row['color_key'])->unique()->values()->all();
        $layer = null;
        $images = [];
        foreach ($colors as $position => $color) {
            $override = $overrides[$color ?? ''] ?? null;
            $photo = $override ?? $photos->get($color ?? '');
            if (! $photo) {
                if ($product->status !== 'published') {
                    continue;
                }
                throw ValidationException::withMessages(['previews' => 'برای همهٔ رنگ‌های انتخاب‌شده عکس کالا یا پیش‌نمایش جداگانه لازم است.']);
            }
            $bytes = Storage::disk($photo->disk)->get($photo->path);
            $size = $bytes ? @getimagesizefromstring($bytes) : false;
            $memory = ini_parse_quantity(ini_get('memory_limit'));
            if (! $size || ($memory > 0 && $memory - memory_get_usage(true) < $size[0] * $size[1] * 8 + 16777216)) {
                throw ValidationException::withMessages(['previews' => 'یکی از عکس‌ها قابل پردازش نیست. عکس کوچک‌تری انتخاب کنید.']);
            }
            $base = $manager->read($bytes)->scaleDown(width: 1200, height: 1200);
            if (! $override) {
                $layer ??= Storage::disk(DesignFiles::DISK)->get($design->preview_path);
                $overlay = $manager->read($layer)->scale(
                    width: max(1, (int) floor($base->width() * $placement['width'] / 100)),
                    height: max(1, (int) floor($base->height() * $placement['height'] / 100)),
                );
                $base->place($overlay, 'top-left', (int) floor($base->width() * $placement['x'] / 100),
                    (int) floor($base->height() * $placement['y'] / 100));
            }
            $path = "catalog/products/{$product->id}/ready-".Str::uuid().'.webp';
            $file = (string) $base->toWebp(84);
            abort_unless($disk->put($path, $file, 'public'), 500);
            $written[] = $path;
            $images[] = [
                'product_id' => $product->id, 'color_key' => $color, 'ready_preview' => true,
                'url' => $disk->url($path), 'stored_path' => $path, 'mime_type' => 'image/webp',
                'ready_source_media_id' => $override?->id, 'position' => $position, 'is_primary' => $color === $cover,
                'size_bytes' => strlen($file), 'width' => $base->width(), 'height' => $base->height(),
                'created_at' => now(), 'updated_at' => now(),
            ];
        }
        $existing = DB::table('product_images')->where('product_id', $product->id)->where('ready_preview', true);
        $old = $existing->pluck('stored_path')->filter()->all();
        $existing->delete();
        DB::table('product_images')->insert($images);
        $primary = collect($images)->firstWhere('is_primary', true) ?? $images[0] ?? null;
        $product->main_image_url = $primary['url'] ?? DB::table('product_images')->where('product_id', $product->id)
            ->orderByDesc('is_primary')->orderBy('position')->value('url');
        $product->save();
        if ($old !== []) {
            DB::afterCommit(function () use ($disk, $old) {
                try {
                    $disk->delete($old);
                } catch (\Throwable $failure) {
                    report($failure);
                }
            });
        }
    }
}
