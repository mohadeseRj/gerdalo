<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\AdminTranslationService as Texts;
use Modules\Catalog\Services\CatalogProductAttributes;
use Modules\Catalog\Services\CatalogVariantOptions;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\ListingPrice;
use Modules\Catalog\Services\RawCatalogMedia;
use Modules\Catalog\Services\ReadyCatalogComposition;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class ReadyCatalogController
{
    public function __construct(
        private readonly ReadyCatalogComposition $composition,
        private readonly CatalogProductAttributes $attributes,
        private readonly RawCatalogMedia $media,
    ) {}

    public function form(?int $id = null)
    {
        $product = $id === null ? null : Product::query()->whereNotNull('ready_configuration')->findOrFail($id);
        $item = null;
        if ($product) {
            $overrides = DB::table('product_images')->where('product_id', $id)->whereNotNull('ready_source_media_id')->get(['color_key', 'ready_source_media_id']);
            $files = $this->media->eligible('photo')->whereIntegerInRaw('id', $overrides->pluck('ready_source_media_id')->all())->get()->keyBy('id');
            $texts = Texts::map('product', [$id])[$id] ?? [];
            $item = [
                'id' => $product->id, 'version' => $product->version, 'raw_id' => $product->selectedModels()->value('product_models.id'),
                'design' => $product->designVersion ? $this->design($product->designVersion->load('design')) : null,
                'variant_ids' => $product->productModel->variants()->where('selection_enabled', true)->whereNotNull('source_variant_id')->pluck('source_variant_id'),
                'share_toman' => $product->designer_share_toman, 'status' => $product->status,
                'discount_percent' => $product->discount_percent,
                'discount_starts_at' => $product->discount_starts_at, 'discount_ends_at' => $product->discount_ends_at,
                'translations' => (object) $texts, 'attributes' => $this->attributes->present($id, $product->productModel->category_id),
                'overrides' => $overrides->filter(fn ($row) => $files->has($row->ready_source_media_id))->values()
                    ->map(fn ($row) => ['color_key' => $row->color_key, 'file' => $this->media->present($files[$row->ready_source_media_id])]),
            ] + $product->ready_configuration;
        }

        return response()->json([
            'item' => $item, 'languages' => Texts::languages(),
            'models' => ProductModel::query()->publishedRaw()
                ->whereIn('product_type', DesignerProductType::query()->select('product_type'))
                ->orderBy('name')->get(['id', 'name'])->all(),
        ]);
    }

    public function source(int $id)
    {
        $source = ProductModel::query()->publishedRaw()->findOrFail($id);
        $policy = DesignerProductType::query()->findOrFail($source->product_type);
        $versions = DesignVersion::query()->whereHas('design', fn ($query) => $query->where('product_type', $source->product_type)
            ->whereIn('designer_id', $this->designers()->select('users.id')))
            ->where(fn ($query) => $query->whereNull('review_status')->orWhereNotIn('review_status', DesignVersion::UNAVAILABLE_STATES))
            ->where(fn ($query) => $query->whereNull('review_share_toman')
                ->orWhereHas('printModels', fn ($models) => $models->whereKey($source->id)))
            ->with('design')->orderByDesc('id')->get()->map($this->design(...));
        $photos = $this->composition->photos($id)->map($this->media->present(...));

        return response()->json([
            'category_id' => $source->category_id,
            'variants' => $this->composition->sourceVariants($source)->values()->map(fn (array $row) => [
                'id' => $row['variant']->id, 'price_toman' => $row['variant']->price_toman, 'stock' => $row['variant']->stock - $row['variant']->reserved_stock,
                'estimate' => app(\Modules\Catalog\Services\PriceTables::class)->estimate($source, $row['variant'], 100),
                'color_key' => $row['color_key'], 'size_key' => $row['size_key'], 'values' => $row['values'],
            ]),
            'photos' => (object) $photos->all(), 'designs' => $versions, 'designers' => $this->designers()->orderBy('first_name')
                ->get(['id', 'first_name', 'last_name'])->map(fn ($owner) => ['id' => $owner->id, 'name' => trim("$owner->first_name $owner->last_name")]),
            'colors' => CatalogVariantOptions::choices('color'), 'sizes' => CatalogVariantOptions::choices('size'),
            'share_min_toman' => (int) $policy->share_min_toman, 'share_max_toman' => (int) $policy->share_max_toman,
            'attributes' => $source->raw_settings['attributes'] ?? [],
        ]);
    }

    public function uploadDesign(Request $request, int $id, DesignFiles $files)
    {
        $source = ProductModel::query()->publishedRaw()->findOrFail($id);
        $policy = DesignerProductType::query()->findOrFail($source->product_type);
        $data = $request->validate([
            'designer_id' => ['required', 'integer', 'min:1'],
            'file' => ['required', 'file', 'max:'.intdiv(DesignerProductType::MAX_BYTES, 1024)],
        ]);
        $owner = $this->designers()->findOrFail($data['designer_id']);
        $version = $files->upload($owner, $policy, $request->file('file'), null)->load('design');
        LogService::audit($request->user(), 'catalog', 'ready_design.upload', ['designer_id' => $owner->id], 'design_version', $version->id);

        return response()->json($this->design($version), 201);
    }

    public function save(Request $request, ?int $id = null)
    {
        $actor = $request->user();
        \App\Support\InputText::normalizeNumbers($request, 'share_toman', 'discount_percent');
        $locales = Texts::languages()->pluck('code')->all();
        $data = $request->validate([
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'raw_id' => ['required', 'integer', 'min:1'], 'design_version_id' => ['required', 'integer', 'min:1'],
            'variant_ids' => ['required', 'array', 'list'], 'variant_ids.*' => ['required', 'integer', 'distinct'],
            'share_toman' => ['required', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
            'status' => ['required', Rule::in(['draft', 'published', 'inactive'])],
            'placement' => ['required', 'array:x,y,width,height'],
            'placement.x' => ['required', 'integer', 'between:0,95'], 'placement.y' => ['required', 'integer', 'between:0,95'],
            'placement.width' => ['required', 'integer', 'between:5,100'], 'placement.height' => ['required', 'integer', 'between:5,100'],
            'discount_percent' => ['required', 'integer', 'between:0,100'],
            'discount_starts_at' => ['nullable', 'date'],
            'discount_ends_at' => ['nullable', 'date', 'after:discount_starts_at'],
            'cover_color' => ['nullable', 'string', 'max:24'],
            'overrides' => ['present', 'array', 'list', 'max:15'],
            'overrides.*' => ['array:color_key,media_id'],
            'overrides.*.color_key' => ['present', 'nullable', 'string', 'max:24'],
            'overrides.*.media_id' => ['required', 'integer', 'min:1'],
            'translations' => ['present', 'array:'.implode(',', $locales)],
            'translations.*' => ['array:name,description,seo_title,seo_description'],
            'translations.*.name' => ['nullable', 'string', 'max:180'],
            'translations.*.description' => ['nullable', 'string', 'max:20000'],
            'translations.*.seo_title' => ['nullable', 'string', 'max:180'],
            'translations.*.seo_description' => ['nullable', 'string', 'max:320'],
        ] + CatalogProductAttributes::RULES);
        $placement = array_map('intval', $data['placement']);
        if ($placement['x'] + $placement['width'] > 100 || $placement['y'] + $placement['height'] > 100) {
            throw ValidationException::withMessages(['placement' => 'جای طرح باید داخل عکس باشد.']);
        }
        if ($data['discount_percent'] > 0 && (blank($data['discount_starts_at'] ?? null) || blank($data['discount_ends_at'] ?? null))) {
            throw ValidationException::withMessages(['discount_starts_at' => 'برای تخفیف، تاریخ شروع و پایان را تعیین کنید.']);
        }
        $written = [];
        try {
            $product = DB::transaction(function () use ($request, $data, $placement, $actor, $id, &$written) {
                $product = $id ? Product::query()->whereNotNull('ready_configuration')->lockForUpdate()->findOrFail($id) : new Product;
                abort_if($id && $product->version !== (int) $data['version'], 409, 'محصول تغییر کرده است. صفحه را دوباره بارگذاری کنید.');
                $sourceType = ProductModel::query()->publishedRaw()->findOrFail($data['raw_id'], ['product_type'])->product_type;
                $policy = DesignerProductType::query()->lockForUpdate()->findOrFail($sourceType);
                $design = DesignVersion::query()->with('design')->lockForUpdate()->findOrFail($data['design_version_id']);
                $source = ProductModel::query()->publishedRaw()->where('product_type', $sourceType)->lockForUpdate()->findOrFail($data['raw_id']);
                $owner = $this->designers()->whereKey($design->design->designer_id)->exists();
                if (! $owner || $design->design->product_type !== $source->product_type
                    || in_array($design->review_status, DesignVersion::UNAVAILABLE_STATES, true) || ! $design->allowsModels([$source->id])
                    || ! Storage::disk(DesignFiles::DISK)->exists($design->preview_path)) {
                    throw ValidationException::withMessages(['design_version_id' => 'این طرح برای کالای انتخاب‌شده قابل استفاده نیست.']);
                }
                if ($data['status'] === 'published' && $design->review_status !== 'approved') {
                    throw ValidationException::withMessages(['design_version_id' => 'برای انتشار محصول، ابتدا طرح را تأیید کنید.']);
                }
                if ($product->status !== $data['status'] && in_array('published', [$product->status, $data['status']], true)) {
                    abort_unless($actor->can('catalog.products.publish'), 403);
                }
                $rows = $this->composition->sourceVariants($source, true)->only($data['variant_ids']);
                $share = (int) $data['share_toman'];
                if ($rows->count() !== count($data['variant_ids'])) {
                    throw ValidationException::withMessages(['variant_ids' => 'ترکیب‌ها باید از کالا و در دسترس باشند.']);
                }
                if ($share < $policy->share_min_toman || $share > $policy->share_max_toman
                    || $rows->max('variant.price_toman') > DesignerProductType::MAX_PRICE - $share) {
                    throw ValidationException::withMessages(['share_toman' => 'سهم طراح باید در محدودهٔ تعیین‌شده برای این نوع کالا باشد.']);
                }
                [$overrides, $colors] = $this->overrides($rows, $data['overrides']);
                if (isset($data['cover_color']) && ! in_array($data['cover_color'], $colors, true)) {
                    throw ValidationException::withMessages(['cover_color' => 'رنگ عکس اصلی را از انتخاب‌های محصول بگیرید.']);
                }
                $before = $id ? Texts::map('product', [$id])[$id] ?? [] : [];
                [$texts, $seo] = $this->strings($data, $before, $product->ready_configuration['seo'] ?? []);
                $hasCompleteTranslation = array_any($texts, fn (array $text) => $text['status'] === 'published');
                if ($data['status'] === 'published' && ! $hasCompleteTranslation) {
                    throw ValidationException::withMessages(['translations' => 'برای انتشار، نام و توضیح را دست‌کم به یک زبان کامل کنید.']);
                }
                $default = $texts[Language::defaultCode()] ?? [];
                $name = $default['name'] ?? collect($texts)->pluck('name')->filter(fn ($name) => filled($name))->first() ?? 'پیش‌نویس محصول';
                $anchor = $id ? $product->productModel()->lockForUpdate()->firstOrFail() : new ProductModel;
                $anchor->fill(['category_id' => $source->category_id, 'name' => $name, 'product_type' => $source->product_type]);
                if (! $id) {
                    $anchor->slug = Texts::legacySlug('product_models', null);
                    $anchor->studio_generated = true;
                    $product->slug = (Str::slug($name) ?: 'product').'-'.strtolower((string) Str::ulid());
                }
                $anchor->save();
                $base = (int) $rows->min('variant.price_toman');
                $discount = (int) $data['discount_percent'];
                $product->fill([
                    'product_model_id' => $anchor->id, 'designer_id' => $design->design->designer_id, 'design_version_id' => $design->id,
                    'name' => $name, 'title' => $name, 'description' => $default['description'] ?? null,
                    'status' => $data['status'], 'is_visible' => $data['status'] === 'published',
                    'published_at' => $data['status'] === 'published' ? ($product->published_at ?? now()) : null,
                    'base_price_toman' => $base, 'designer_share_toman' => $share,
                    'discount_percent' => $discount, 'discount_starts_at' => $discount ? Carbon::parse($data['discount_starts_at'])->utc() : null,
                    'discount_ends_at' => $discount ? Carbon::parse($data['discount_ends_at'])->utc() : null,
                    'ready_configuration' => ['placement' => $placement, 'cover_color' => $data['cover_color'] ?? $colors[0], 'seo' => $seo],
                    'version' => $id ? $product->version + 1 : 1,
                ]);
                $product->save();
                $product->selectedModels()->sync([$source->id]);
                $this->composition->syncVariants($product, $rows);
                \Modules\Catalog\Services\DiscountRules::lock();
                \Modules\Catalog\Services\DiscountRules::assertCompatible($product);
                app(\Modules\Catalog\Services\PriceTables::class)->refreshProduct($product);
                $variants = Texts::variantsByModel([$anchor->id])[$anchor->id] ?? [];
                foreach ($texts as $code => &$text) {
                    $text['slug'] = $before[$code]['slug'] ?? $product->slug;
                }
                unset($text);
                Texts::save($request, $product, 'product', $texts, $before, $variants);
                $this->attributes->replace($product->id, (int) $source->category_id, $data['attributes'] ?? []);
                $this->composition->previews($product, $design, $rows, $this->composition->photos($source->id, true),
                    $overrides, $placement, $product->ready_configuration['cover_color'], $written);
                LogService::audit($actor, 'catalog', 'ready_product.save', ['status' => $product->status, 'version' => $product->version], 'product', $product->id);

                return $product;
            });
        } catch (\Throwable $failure) {
            if ($written !== []) {
                try {
                    Storage::disk(config('catalog.images.disk'))->delete($written);
                } catch (\Throwable $cleanupFailure) {
                    report($cleanupFailure);
                }
            }
            throw $failure;
        }

        $offer = DB::table('products')
            ->leftJoin('catalog_variants as displayed', fn ($join) => $join->whereRaw('displayed.id = '.ProductOffer::displayVariantSql(false)))
            ->where('products.id', $product->id)
            ->selectRaw(ProductOffer::unitSql('displayed').' AS original_price')
            ->selectRaw(ListingPrice::discountPercentSql('displayed').' AS rate')
            ->first();
        // MariaDB returns a calculated column as text.
        $unit = (int) ($offer->original_price ?? $product->base_price_toman + $product->designer_share_toman);
        return response()->json([
            'id' => $product->id, 'version' => $product->version, 'status' => $product->status,
            'original_price' => $unit,
            'final_price' => ListingPrice::finalToman($unit, 0, $offer->rate),
        ], $id ? 200 : 201);
    }

    private function designers()
    {
        return User::query()->whereIn('type', ['designer', 'customer'])->where('designer_status', DesignerAccess::APPROVED)->where('is_active', true);
    }

    private function design(DesignVersion $version): array
    {
        return $version->only(['id', 'design_id', 'original_name', 'review_status', 'review_share_toman', 'mime_type', 'version'])
            + ['designer_id' => $version->design->designer_id];
    }

    private function overrides($rows, array $list): array
    {
        $colors = $rows->pluck('color_key')->unique()->values()->all();
        $files = $this->media->eligible('photo')->whereIntegerInRaw('id', array_column($list, 'media_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $result = [];
        foreach ($list as $index => $entry) {
            $key = $entry['color_key'] ?? '';
            if (! in_array($entry['color_key'], $colors, true) || isset($result[$key]) || ! $files->has($entry['media_id'])) {
                throw ValidationException::withMessages(["overrides.$index" => 'عکس جایگزین باید برای یکی از رنگ‌های انتخاب‌شده باشد.']);
            }
            $result[$key] = $files[$entry['media_id']];
        }

        return [$result, $colors];
    }

    private function strings(array $data, array $before, array $seo): array
    {
        $rows = [];
        foreach ($data['translations'] as $locale => $value) {
            $name = isset($value['name']) ? trim(strip_tags($value['name'])) : null;
            $description = isset($value['description']) ? Texts::prepare('product', [$locale => ['description' => $value['description']]], [$locale => $before[$locale] ?? []])[$locale]['description'] : null;
            $status = $data['status'] === 'published' && filled($name) && filled(trim(strip_tags($description ?? ''))) ? 'published' : 'draft';
            $rows[$locale] = [
                'name' => $name, 'title' => $name, 'description' => $description,
                'status' => $status, 'published_at' => $status === 'published' ? ($before[$locale]['published_at'] ?? null) : null,
            ];
            $seo[$locale] = array_intersect_key($value, array_flip(['seo_title', 'seo_description']));
        }

        return [$rows, $seo];
    }
}
