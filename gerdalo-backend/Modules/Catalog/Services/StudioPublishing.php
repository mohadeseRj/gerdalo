<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\StudioWork;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class StudioPublishing
{
    public function __construct(private ReadyCatalogComposition $composition, private PriceTables $prices) {}

    public function file(User $owner, int $id): DesignVersion
    {
        $version = DesignVersion::whereHas('design', fn ($query) => $query->ownedByDesigner($owner->id))->findOrFail($id);
        abort_if(in_array($version->review_status, ['rejected', 'inactive']), 422);
        return $version;
    }

    public function options(?DesignVersion $file, int $factor, array $choices = []): array
    {
        $models = ProductModel::publishedRaw()->orderBy('name')->get();
        $areas = DB::table('catalog_model_print_areas')->whereIn('product_model_id', $models->modelKeys())
            ->orderBy('position')->get()->groupBy('product_model_id');
        $result = [];
        foreach ($models as $model) {
            $area = $areas[$model->id][0] ?? null;
            $rows = $this->composition->sourceVariants($model);
            $photos = $this->composition->photos($model->id);
            $colors = $rows->mapWithKeys(fn ($row) => [$row['color_key'] ?? '' => ($photos->get($row['color_key'] ?? '') ?? $photos->get(''))?->url]);
            $choice = $choices[$model->id] ?? [];
            $scale = ($choice['scale'] ?? 100) / 100;
            $ppi = null;
            $placement = null;
            if ($area && $file) {
                $width = $area->width_mm - 2 * $area->safe_margin_mm;
                $height = $area->height_mm - 2 * $area->safe_margin_mm;
                if ($width > 0 && $height > 0) {
                    $mm = min($width / $file->width, $height / $file->height) * $scale;
                    $ppi = 25.4 / $mm;
                    $frame = $model->raw_settings['area_details'][0]['frame'] ?? ['x'=>0,'y'=>0,'width'=>1,'height'=>1];
                    $w = $file->width * $mm / $area->width_mm;
                    $h = $file->height * $mm / $area->height_mm;
                    $x = ($choice['x'] ?? 50) / 100;
                    $y = ($choice['y'] ?? 50) / 100;
                    $placement = [
                        'width' => 100 * $frame['width'] * $w,
                        'height' => 100 * $frame['height'] * $h,
                        'x' => 100 * ($frame['x'] + $frame['width'] * ($area->safe_margin_mm / $area->width_mm + ($width / $area->width_mm - $w) * $x)),
                        'y' => 100 * ($frame['y'] + $frame['height'] * ($area->safe_margin_mm / $area->height_mm + ($height / $area->height_mm - $h) * $y)),
                    ];
                }
            }
            $enabled = $colors->filter()->only($choice['colors'] ?? $colors->keys());
            $reason = match (true) {
                !$model->price_ready => 'price',
                !$area || !$enabled->count() => 'unavailable',
                $file && (!$ppi || $ppi < 72) => 'quality',
                default => null,
            };
            $prices = $reason ? [] : $rows->filter(fn ($row) => $enabled->has($row['color_key'] ?? ''))
                ->map(fn ($row) => $this->prices->estimate($model, $row['variant'], $factor))->sortBy('unit')->first();
            $result[$model->id] = ['id' => $model->id, 'name' => $model->name, 'slug' => $model->slug, 'type' => $model->product_type,
                'colors' => (object) $colors->filter()->all(), 'placement' => $placement, 'reason' => $reason,
                'areas' => $areas[$model->id] ?? [],
                'area' => $area ? (array) $area + ($model->raw_settings['area_details'][0] ?? []) : null,
                'pixels' => $file?->only('width', 'height'),
                'ppi' => $ppi ? floor($ppi) : null, 'estimate' => $prices];
        }
        return $result;
    }

    public function validate(StudioWork $work): array
    {
        $draft = $work->draft;
        $owner = $work->designer;
        app(DesignerTerms::class)->ensureCanSubmit($owner);
        $data = validator($draft, [
            'name' => 'required|string|max:180', 'file' => 'required|integer',
            'style' => 'required|integer', 'topic' => 'required|integer', 'models' => 'required|array|min:1',
            'rights' => 'accepted', 'matches' => 'accepted',
        ])->validate();
        foreach (['style','topic'] as $kind) {
            abort_unless(DB::table('studio_topics')->where('kind', $kind)->whereNull('merged_into')->where('id', $data[$kind])->exists(), 422);
        }
        $file = $this->file($owner, $data['file']);
        foreach ([$file->original_path, $file->preview_path] as $path) {
            abort_unless(Storage::disk(DesignFiles::DISK)->exists($path), 422);
        }
        if (!empty($draft['source'])) {
            $source = self::gallery()->where('products.design_version_id', $draft['source'])->first();
            abort_unless($source && $file->sha256 !== DesignVersion::findOrFail($draft['source'])->sha256, 422, 'source');
        }
        foreach ($work->partners ?? [] as $partner) {
            abort_unless($partner['accepted'] && DesignerAccess::allowsPanel(User::findOrFail($partner['id'])), 422, 'partners');
        }
        $options = $this->options($file, $draft['factor'], $draft['models']);
        foreach ($draft['models'] as $id => $choice) {
            $option = $options[$id] ?? null;
            if (!$option || $option['reason'] || !in_array($choice['cover'], $choice['colors'], true)
                || array_diff($choice['colors'], array_keys((array) $option['colors']))) {
                throw ValidationException::withMessages(["models.$id" => $option['reason'] ?? 'unavailable']);
            }
        }
        return $options;
    }

    public static function gallery()
    {
        return ProductOffer::visibleProducts()->join('studio_work_products as swp', 'swp.product_id', 'products.id')
            ->where('swp.customizable', true)->where('swp.stopped', false);
    }

    public static function weights(StudioWork $work): array
    {
        $shares = array_column($work->partners ?? [], 'weight', 'id');
        return [$work->designer_id => 10000 - array_sum($shares)] + $shares;
    }

    public static function productShares(int $product): array
    {
        $id = DB::table('studio_work_products')->where('product_id', $product)->value('studio_work_id');
        return $id ? self::weights(StudioWork::findOrFail($id)) : [];
    }

    public function apply(StudioWork $work, int $id, array $option, array &$written): void
    {
        $draft = $work->draft;
        $choice = $draft['models'][$id];
        $model = ProductModel::publishedRaw()->lockForUpdate()->findOrFail($id);
        $file = $this->file($work->designer, $draft['file']);
        $linked = $work->products()->where('product_model_id', $id)->first();
        $product = $linked ? Product::lockForUpdate()->findOrFail($linked->product_id) : new Product;
        $rows = $this->composition->sourceVariants($model, true)->filter(fn ($row) => in_array($row['color_key'] ?? '', $choice['colors'], true));
        abort_if($rows->isEmpty(), 422);
        $name = $draft['name'].' · '.$model->name;
        if (!$linked) {
            $anchor = new ProductModel(['name' => $name, 'category_id' => $model->category_id,
                'product_type' => $model->product_type, 'slug' => AdminTranslationService::legacySlug('product_models', null)]);
            $anchor->studio_generated = true;
            $anchor->save();
            $product->product_model_id = $anchor->id;
            $product->slug = 'studio-'.$work->id.'-'.$id;
            $product->designer_id = $work->designer_id;
        }
        $publish = $draft['auto'] || $product->status === 'published';
        $product->fill(['name' => $name, 'title' => $name, 'description' => $draft['description'] ?? null,
            'design_version_id' => $file->id, 'design_factor' => $draft['factor'], 'designer_share_toman' => null,
            'status' => $publish ? 'published' : 'draft', 'is_visible' => $publish, 'review_status' => 'approved',
            'published_at' => $publish ? ($product->published_at ?? now()) : null,
            'base_price_toman' => $rows->min('variant.price_toman'), 'version' => ($product->version ?? 0) + 1,
            'ready_configuration' => ['placement' => $option['placement'], 'cover_color' => $choice['cover'], 'seo' => []]]);
        $product->save();
        $product->selectedModels()->sync([$id]);
        $this->composition->syncVariants($product, $rows);
        $photos = $this->composition->photos($id, true);
        foreach ($choice['colors'] as $color) {
            if (!$photos->has($color) && $photos->has('')) $photos->put($color, $photos->get(''));
        }
        $this->composition->previews($product, $file, $rows, $photos, [],
            $option['placement'], $choice['cover'] ?: null, $written);
        $this->prices->refreshProduct($product);
        foreach (['fa' => $name, 'en' => $draft['english'] ?? null] as $locale => $title) {
            if (!$title && !$linked) continue;
            DB::table('content_translations')->updateOrInsert(['product_id' => $product->id, 'locale' => $locale], [
                'entity_type' => 'product', 'name' => $title, 'title' => $title, 'description' => $draft['description'] ?? null,
                'slug' => $product->slug, 'status' => $title ? 'published' : 'draft', 'published_at' => $title ? now() : null,
            ]);
        }
        $snapshot = self::snapshot($draft, $id);
        $work->products()->updateOrInsert(['studio_work_id' => $work->id, 'product_model_id' => $id], [
            'product_id' => $product->id, 'stopped' => false, 'customizable' => $draft['custom'] && in_array($id, $draft['allowed'], true),
            'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR),
        ]);
        $file->update(['review_status' => 'approved']);
        if ($publish) self::addToCollection($work, [$product->id]);
    }

    /** The collection the designer chose for the work takes its products once they are published (F-339, F-448). */
    public static function addToCollection(StudioWork $work, array $products): void
    {
        $id = $work->draft['collection'] ?? null;
        $collection = $id ? CatalogCollection::query()->ownedByDesigner($work->designer_id)->lockForUpdate()->find($id) : null;
        if (!$collection) return;
        $members = $collection->products()->pluck('products.id')->all();
        $new = array_slice(array_values(array_diff($products, $members)), 0,
            max(0, config('catalog.taxonomies.collection_products') - count($members)));
        if (!$new) return;
        $position = $collection->products()->max('catalog_collection_product.position') ?? -1;
        foreach ($new as $product) {
            $collection->products()->attach($product, ['position' => ++$position]);
        }
        $collection->increment('version');
    }

    public static function snapshot(array $draft, int $id): array
    {
        unset($draft['step'], $draft['rights'], $draft['matches'], $draft['factor'], $draft['auto'], $draft['collection']);
        $draft['models'] = [$id => $draft['models'][$id]];
        $draft['custom'] = $draft['custom'] && in_array($id, $draft['allowed']);
        unset($draft['allowed']);
        return $draft;
    }
}
