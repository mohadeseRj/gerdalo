<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\Language;
use App\Services\ContentLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Http\Requests\SaveRawCatalogModelRequest;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\AdminTranslationService;
use Modules\Catalog\Services\CatalogProductAttributes;
use Modules\Catalog\Services\CatalogVariantOptions;
use Modules\Catalog\Services\RawCatalogInventory;
use Modules\Catalog\Services\RawCatalogMedia;
use Modules\Log\Services\LogService;
use Modules\Media\Models\Media;

final class RawCatalogController
{
    private const TEXT_FIELDS = ['name', 'description', 'print_description', 'seo_title', 'seo_description'];

    public function __construct(
        private readonly RawCatalogInventory $inventory,
        private readonly RawCatalogMedia $media,
        private readonly CatalogProductAttributes $attributes,
    ) {}

    public function index(Request $request)
    {
        $input = $request->validate([
            'q' => ['nullable', 'string', 'max:120'], 'category_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', Rule::in(['draft', 'published', 'inactive'])], 'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $query = $this->models();
        if (($search = $input['q'] ?? null) !== null) {
            $query->where(fn (Builder $matches) => $matches->where('name', 'like', "%$search%")->orWhereExists(
                DB::table('catalog_raw_model_translations')->selectRaw('1')->whereColumn('product_model_id', 'product_models.id')->where('name', 'like', "%$search%"),
            ));
        }
        if ($category = $input['category_id'] ?? null) {
            $query->where('category_id', $category);
        }
        $counts = (clone $query)->selectRaw('raw_status, COUNT(*) AS total')->groupBy('raw_status')->pluck('total', 'raw_status');
        if ($status = $input['status'] ?? null) {
            $query->where('raw_status', $status);
        }
        $available = fn (Builder $variants) => $variants->where('is_active', true)->where('selection_enabled', true);
        $page = $query->withMin(['variants as price_toman' => $available], 'price_toman')
            ->withSum(['variants as stock' => $available], 'stock')->orderByDesc('id')->paginate(20);
        $photos = self::photoRows($page->pluck('id')->all())->groupBy('product_model_id');

        return response()->json([
            'items' => $page->map(fn (ProductModel $model) => [
                'id' => $model->id, 'name' => $model->name, 'category_id' => $model->category_id,
                'price_ready' => (bool) $model->price_ready,
                'status' => $model->raw_status, 'price_toman' => $model->price_toman === null ? null : (int) $model->price_toman,
                'stock' => (int) $model->stock, 'photo' => self::defaultPhoto($photos->get($model->id, collect()))?->url,
            ])->all(),
            'total' => $page->total(), 'counts' => $counts, 'categories' => $this->categories(),
        ]);
    }

    public function form(Request $request, ?int $id = null)
    {
        $draft = DB::table('catalog_raw_drafts')->where('user_id', $request->user()->id)->where('model_id', $id ?? 0)->value('snapshot');
        return response()->json([
            'draft' => $draft ? json_decode($draft, true) : null,
            'models' => $this->models()->where('id', '!=', $id ?? 0)->orderBy('name')->get(['id', 'name']),
            'item' => $id === null ? null : $this->present($this->models()->findOrFail($id)),
            'categories' => $this->categories(), 'languages' => AdminTranslationService::languages(),
            'product_types' => DesignerProductType::query()->orderBy('product_type')->pluck('product_type'),
            'choices' => $this->choices(), 'print_file_max_kb' => config('catalog.raw_models.print_file_max_kb'),
        ]);
    }

    public function draft(Request $request, int $id)
    {
        abort_unless($request->user()->can($id ? 'catalog.products.update' : 'catalog.products.create'), 403);
        $data = $request->validate(['snapshot' => 'required|array']);
        if ($id) $request->validate(['snapshot.version' => 'required|integer']);
        $encoded = json_encode($data['snapshot'], JSON_THROW_ON_ERROR);
        abort_if(strlen($encoded) > 500000, 422);
        if ($id) abort_if($this->models()->findOrFail($id)->raw_version !== ($data['snapshot']['version'] ?? null), 409);
        DB::table('catalog_raw_drafts')->updateOrInsert(['user_id' => $request->user()->id, 'model_id' => $id],
            ['snapshot' => $encoded, 'updated_at' => now()]);
        return response()->noContent();
    }

    public function subscribe(Request $request, int $id)
    {
        $variantId = $request->validate(['variant_id' => 'required|integer|min:1'])['variant_id'];
        DB::transaction(function () use ($request, $id, $variantId) {
            $model = $this->models()->where('raw_status', 'published')->lockForUpdate()->findOrFail($id);
            $variant = $model->variants()->where('is_active', true)->where('selection_enabled', true)->lockForUpdate()->findOrFail($variantId);
            abort_if($variant->stock > $variant->reserved_stock, 409);
            DB::table('catalog_restock_requests')->insertOrIgnore([
                'variant_id' => $variantId, 'user_id' => $request->user()->id, 'created_at' => now(),
            ]);
        });
        return response()->noContent();
    }

    public function save(SaveRawCatalogModelRequest $request, ?int $id = null)
    {
        $input = $request->validated();
        $choices = $this->choices();
        $settings = array_intersect_key($input, array_flip(['color_keys', 'size_keys', 'options', 'similar_ids', 'specifications', 'extra_photos', 'model_3d_id']));
        foreach ($choices as $kind => $available) {
            if (array_diff($settings[$kind.'_keys'], array_column($available, 'key')) !== []) {
                throw ValidationException::withMessages([$kind.'_keys' => 'از فهرست گزینه‌های ثابت انتخاب کنید.']);
            }
        }
        $rows = $this->inventory->validate($settings, $input['combinations']);
        $model = DB::transaction(function () use ($request, $input, $choices, $settings, $rows, $id) {
            $model = $id === null ? new ProductModel : $this->models()->lockForUpdate()->findOrFail($id);
            abort_if($id !== null && $model->raw_version !== (int) $input['version'], 409, 'کالا تغییر کرده است. صفحه را دوباره بارگذاری کنید.');
            $previous = $model->raw_status;
            $prices = app(\Modules\Catalog\Services\PriceTables::class);
            $rates = $input['prices'] ?? ($model->price_ready ? $prices->current($model) : null);
            if ($rates) {
                if (isset($input['prices'])) {
                    $rates['additions'] = collect($rates['additions'])->mapWithKeys(fn ($amount, $key) => [
                        hash('sha256', json_encode(json_decode($key, true), JSON_THROW_ON_ERROR)) => $amount,
                    ])->all();
                }
                foreach ($rows as $key => &$row) {
                    $row['price_toman'] = $rates['production'][0]['amount'] + ($rates['additions'][$key] ?? 0);
                }
                unset($row);
            }
            $category = \Modules\Catalog\Models\Category::lockForUpdate()->findOrFail($input['category_id']);
            if ($input['status'] === 'published' && !$category->is_active) {
                throw ValidationException::withMessages(['category_id' => 'دستهٔ کالا غیرفعال است.']);
            }
            $actor = $request->user();
            if ($previous !== $input['status'] && in_array('published', [$previous, $input['status']], true)) {
                abort_unless($actor->can('catalog.products.publish'), 403);
            }
            $texts = array_replace($id === null ? [] : $this->translations($id), $this->cleanTranslations($input['translations']));
            $settings['attributes'] = $this->attributes->normalizeTemplate(
                (int) $input['category_id'], $input['attributes'] ?? [], $model->raw_settings['attributes'] ?? [],
            );
            [$media, $areas] = $this->validateFiles($input, $settings['color_keys']);
            $settings['area_details'] = array_map(fn ($area) => array_intersect_key($area, array_flip(['frame', 'fee_toman', 'side'])), $input['print_areas']);
            foreach (['extra_photos', 'model_3d_id'] as $field) {
                if (($settings[$field] ?? null) != ($model->raw_settings[$field] ?? null)) {
                    abort_unless($actor->can('catalog.images.manage'), 403);
                }
            }
            foreach ($settings['extra_photos'] ?? [] as $photo) {
                abort_unless(in_array($photo['color_key'], $settings['color_keys'], true)
                    && $this->media->eligible('photo')->whereKey($photo['media_id'])->exists(), 422);
            }
            if (!empty($settings['model_3d_id'])) abort_unless($this->media->eligible('model3d')->whereKey($settings['model_3d_id'])->exists(), 422);
            if (isset($settings['similar_ids'])) {
                abort_if(in_array($id, $settings['similar_ids']) || $this->models()->whereKey($settings['similar_ids'])->count() !== count($settings['similar_ids']), 422);
            }
            if (array_diff(array_keys($settings['specifications'] ?? []), $category->model_defaults['specs'] ?? [])) {
                throw ValidationException::withMessages(['specifications' => 'ردیف مشخصات در دستهٔ انتخابی وجود ندارد.']);
            }
            if ($input['status'] === 'published') {
                $this->validatePublication($texts, $media, $rows, $areas);
            }
            $name = $texts[Language::defaultCode()]['name'] ?? collect($texts)->pluck('name')->filter(fn ($name) => filled($name))->first() ?? 'پیش‌نویس کالا';
            $model->fill(['category_id' => $input['category_id'], 'product_type' => $input['product_type'] ?? null, 'name' => $name]);
            if ($id === null) {
                $stem = mb_substr(AdminTranslationService::normalizeSlug($name) ?? 'raw-product', 0, 100);
                $model->slug = $stem.'-'.strtolower((string) Str::ulid());
            }
            $model->raw_status = $input['status'];
            $model->raw_version = $id === null ? 1 : $model->raw_version + 1;
            $model->raw_settings = $settings;
            $model->save();
            $translationRows = [];
            foreach ($texts as $locale => $text) {
                $translationRows[] = $text + ['locale' => $locale, 'product_model_id' => $model->id];
            }
            DB::table('catalog_raw_model_translations')->upsert($translationRows, ['product_model_id', 'locale'], self::TEXT_FIELDS);
            $this->saveFiles($model->id, $media, $areas, $actor->can('catalog.images.manage'));
            $this->inventory->sync($model, $rows, $choices, $actor);
            if ($previous === 'published' && $model->raw_status !== 'published') {
                $this->inventory->stopDesignerProducts($model);
            } elseif ($previous !== 'published' && $model->raw_status === 'published') {
                $this->inventory->restoreDesignerProducts($model);
            }
            \Modules\Catalog\Services\DiscountRules::lock();
            \Modules\Catalog\Services\DiscountRules::assertCompatible();
            $model->load('variants');
            if (isset($input['prices'])) {
                abort_unless($actor->can('catalog.variants.manage'), 403);
                abort_if($model->price_revision != ($input['price_revision'] ?? 0), 409, 'جدول قیمت تغییر کرده است.');
                $prices->apply($model, $rates, $actor);
            } elseif (!$model->price_revision) {
                $prices->initialize($model);
            } elseif ($model->price_ready) {
                $prices->refreshModel($model);
            }
            DB::table('catalog_raw_drafts')->where('user_id', $actor->id)->where('model_id', $id ?? 0)->delete();
            LogService::audit($actor, 'catalog', $id === null ? 'raw_model.create' : 'raw_model.update', [
                'status' => $model->raw_status, 'version' => $model->raw_version,
            ], 'product_model', $model->id);

            return $model;
        }, 3);

        return response()->json($this->present($model), $id === null ? 201 : 200);
    }

    public function library(Request $request)
    {
        $data = $request->validate(['kind' => ['required', Rule::in(['photo', 'mockup', 'model3d'])], 'q' => ['nullable', 'string', 'max:120']]);
        $query = $this->media->eligible($data['kind']);
        if (($search = $data['q'] ?? null) !== null) {
            $query->where('original_filename', 'like', "%$search%");
        }
        $page = $query->latest('id')->paginate(18);

        return response()->json(['items' => $page->map($this->media->present(...))->all(), 'total' => $page->total()]);
    }

    public function upload(Request $request)
    {
        $kind = $request->validate(['kind' => ['required', Rule::in(['photo', 'mockup', 'model3d'])]])['kind'];
        $limit = config($kind === 'photo' ? 'catalog.raw_models.photo_max_kb' : 'catalog.raw_models.print_file_max_kb');
        $request->validate(['file' => ['required', 'file', 'max:'.$limit]], [
            'file.required' => 'یک فایل انتخاب کنید.',
            'file.uploaded' => 'فایل بارگذاری نشد. حجم فایل را بررسی کنید.',
            'file.max' => 'حجم فایل بیشتر از حد مجاز است.',
        ]);

        return response()->json($this->media->present($this->media->upload($request->file('file'), $kind, $request->user()->id)), 201);
    }

    public function download(int $id)
    {
        $file = $this->media->eligible('mockup')->find($id) ?? $this->media->eligible('model3d')->findOrFail($id);

        return Storage::disk($file->disk)->download($file->path, $file->filename, [
            'Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
        ]);
    }

    public function publicGuide(string $slug, int $id)
    {
        $model = $this->models()->publishedRaw()->where('slug', $slug)->firstOrFail();
        $category = \Modules\Catalog\Models\Category::findOrFail($model->category_id);
        abort_unless((int) ($category->model_defaults['guide_id'] ?? 0) === $id
            || DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->where('guide_media_id', $id)->exists(), 404);
        $file = $this->media->eligible('mockup')->findOrFail($id);
        return Storage::disk($file->disk)->download($file->path, $file->filename, [
            'Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function editor(Request $request)
    {
        $locale = ContentLocale::fromRequest($request)->locale;
        $models = $this->models()->publishedRaw()
            ->join('catalog_raw_model_translations as text', 'text.product_model_id', 'product_models.id')
            ->where('text.locale', $locale)->where('text.name', '<>', '')->where('text.description', '<>', '')
            ->orderBy('text.name')->get(['product_models.id', 'product_models.slug', 'product_models.product_type', 'text.name']);
        $photos = self::photoRows($models->pluck('id')->all())->groupBy('product_model_id');
        return response()->json([
            'models' => $models->map(fn ($model) => [
                'slug' => $model->slug, 'name' => $model->name, 'type' => $model->product_type,
                'photo' => self::defaultPhoto($photos->get($model->id, collect()))?->url,
            ])->filter(fn ($row) => $row['photo'])->values(),
            'tools' => EditorToolsController::published(),
        ] + EditorToolsController::settings())->header('Cache-Control', 'no-store');
    }

    /** $stored also reads a product that is no longer sold, for a design already made on it. */
    public function editorModel(Request $request, string $slug, bool $stored = false)
    {
        $item = $this->publicItem($request, $slug, $stored)->getData(true);
        $model = ($stored ? $this->models() : $this->models()->publishedRaw())->where('slug', $slug)->firstOrFail();
        $settings = $model->raw_settings;
        $photos = $settings['extra_photos'] ?? [];
        $files = $this->media->eligible('photo')->whereKey(array_column($photos, 'media_id'))->get()->keyBy('id');
        $item['views'] = collect($photos)->filter(fn ($photo) => isset($files[$photo['media_id']]))
            ->map(fn ($photo) => ['color' => $photo['color_key'], 'side' => $photo['side'], 'url' => $files[$photo['media_id']]->url])->values();
        $item['areas'] = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)
            ->orderBy('position')->get(['name', 'width_mm', 'height_mm', 'pixel_width', 'pixel_height', 'safe_margin_mm'])
            ->map(fn ($area, $i) => (array) $area + ($settings['area_details'][$i] ?? []) + ['side' => 'front']);
        $colors = collect(CatalogVariantOptions::choices('color'));
        $variants = $model->variants()->get(['id', 'color'])->keyBy('id');
        foreach ($item['variants'] as &$variant) {
            $variant['color_key'] ??= $colors->first(fn ($color) => in_array($variants[$variant['id']]->color, $color['labels'], true))['key'] ?? null;
        }
        unset($variant);
        $item['model3d'] = !empty($settings['model_3d_id']) && (!$stored || $this->models()->publishedRaw()->whereKey($model->id)->exists()) ? '/v1/editor/'.rawurlencode($slug).'/model3d' : null;
        $item['slug'] = $slug;
        $item['guide'] = $this->translations($model->id)[ContentLocale::fromRequest($request)->locale]['print_description'] ?? null;
        return response()->json($item)->header('Cache-Control', 'no-store');
    }

    public function editorMockup(string $slug)
    {
        $model = $this->models()->publishedRaw()->where('slug', $slug)->firstOrFail();
        $file = $this->media->eligible('model3d')->findOrFail($model->raw_settings['model_3d_id'] ?? 0);
        return Storage::disk($file->disk)->response($file->path, null, [
            'Content-Type' => 'model/gltf-binary', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function publicItem(Request $request, string $slug, bool $stored = false)
    {
        $locale = ContentLocale::fromRequest($request)->locale;
        $model = ($stored ? $this->models() : $this->models()->publishedRaw())->where('slug', $slug)->firstOrFail();
        $translations = $this->translations($model->id);
        $translation = $translations[$locale] ?? [];
        $photos = self::photoRows([$model->id]);
        $default = self::defaultPhoto($photos);
        // For a saved design a missing translation does not stop the sale; the cart sells it in every language.
        $sold = $this->models()->publishedRaw()->whereKey($model->id)->exists();
        $listed = $this->complete($translation) && $default;
        abort_unless($stored || $listed, 404);
        if (!$listed) $translation = array_filter($translation) + (current($translations) ?: [])
            + ['name' => $model->name, 'description' => null, 'seo_title' => null, 'seo_description' => null];
        $colors = collect(CatalogVariantOptions::choices('color'))
            ->whereIn('key', $model->raw_settings['color_keys'] ?? [])->values()->map(fn (array $color) => [
                'key' => $color['key'], 'label' => $color['labels'][$locale] ?? $color['labels']['en'],
                'swatch' => $color['swatch'],
                'photo' => self::defaultPhoto($photos->where('color_key', $color['key']))?->url,
            ]);

        $defaults = \Modules\Catalog\Models\Category::findOrFail($model->category_id)->model_defaults ?? [];
        $guidePath = '/v1/raw-products/'.rawurlencode($model->slug).'/guide/';
        return response()->json([
            'slug' => $slug, 'name' => $translation['name'], 'description' => $translation['description'],
            'seo_title' => $translation['seo_title'], 'seo_description' => $translation['seo_description'],
            'photo' => $default?->url, 'colors' => $colors,
            'variants' => $model->variants()->when(!$stored, fn ($query) => $query->where('is_active', true)->where('selection_enabled', true))
                ->orderBy('id')->get()->map(fn ($variant) => [
                'id' => $variant->id, 'color_key' => $variant->color_key,
                'label' => implode(' / ', array_filter([$variant->size, $variant->model])),
                'size_key' => \Modules\Catalog\Services\ProductPage::sizeKey($variant->size),
                'size' => $variant->size, 'model' => $variant->model,
                'stock' => $sold && $variant->is_active && $variant->selection_enabled ? $variant->stock - $variant->reserved_stock : 0,
                'price' => app(\Modules\Catalog\Services\PriceTables::class)->estimate($model, $variant, null)['unit'],
                'ready' => (bool) $model->price_ready,
            ]),
            'specifications' => $model->raw_settings['specifications'] ?? [],
            'guides' => DB::table('catalog_model_print_areas')->where('product_model_id', $sold ? $model->id : 0)->whereNotNull('guide_media_id')
                ->orderBy('position')->get(['name', 'guide_media_id'])->map(fn ($area) => [
                    'name' => $area->name, 'url' => $guidePath.$area->guide_media_id,
                ]),
            'print_training' => $sold && isset($defaults['guide_id']) ? $guidePath.$defaults['guide_id'] : null,
            'category_defaults' => array_intersect_key($defaults, array_flip(['days', 'notes', 'sizes'])),
        ])->header('Cache-Control', 'no-store');
    }

    public function publicPage(Request $request, string $slug, \Modules\Catalog\Services\RawProductPage $page)
    {
        $item = $this->publicItem($request, $slug)->getData(true);
        $model = $this->models()->publishedRaw()->where('slug', $slug)->firstOrFail();

        return response()->json($page->present($item, $model, ContentLocale::fromRequest($request)))->header('Cache-Control', 'no-store');
    }

    private function models(): Builder
    {
        return ProductModel::query()->whereNotNull('raw_status')->where('studio_generated', false);
    }

    private function choices(): array
    {
        return ['color' => CatalogVariantOptions::choices('color'), 'size' => CatalogVariantOptions::choices('size')];
    }

    private function categories(): array
    {
        $query = DB::table('catalog_categories as category');
        (new ContentLocale(Language::defaultCode()))->join($query, 'category', 'category.id', 'translation');

        return $query->orderBy('category.position')->orderBy('category.id')
            ->selectRaw('category.id, category.model_defaults, COALESCE(translation.name, category.name) AS name')->get()->map(function ($row) {
                $row->model_defaults = json_decode($row->model_defaults ?? 'null', true);
                return $row;
            })->all();
    }

    private function translations(int $id): array
    {
        return DB::table('catalog_raw_model_translations')->where('product_model_id', $id)
            ->get([...self::TEXT_FIELDS, 'locale'])->mapWithKeys(fn (object $row) => [$row->locale => array_intersect_key((array) $row, array_flip(self::TEXT_FIELDS))])->all();
    }

    private function cleanTranslations(array $translations): array
    {
        $empty = array_fill_keys(self::TEXT_FIELDS, null);

        return array_map(fn (array $text) => array_map(function (?string $value) {
            $plain = trim(strip_tags($value ?? ''));

            return $plain === '' ? null : $plain;
        }, $text + $empty), $translations);
    }

    private function complete(array $text): bool
    {
        return filled($text['name'] ?? null) && filled($text['description'] ?? null);
    }

    private function validatePublication(array $texts, array $media, array $combinations, array $areas): void
    {
        $errors = [];
        if (!$areas) $errors['print_areas'] = 'برای انتشار دست‌کم یک محل چاپ تعریف کنید.';
        if (array_any($combinations, fn ($row) => $row['is_active'] && $row['price_toman'] <= 0)) {
            $errors['price'] = 'قیمت ترکیب‌های فعال را وارد کنید.';
        }
        $active = AdminTranslationService::languages()->pluck('code')->all();
        if (! array_any(array_intersect_key($texts, array_flip($active)), $this->complete(...))) {
            $errors['translations'] = 'برای نمایش کالا، نام و توضیح را دست‌کم در یک زبان کامل کنید.';
        }
        if (! array_any($media, fn (array $file) => $file['is_default'])) {
            $errors['media'] = 'برای نمایش کالا، دست‌کم یک عکس پیش‌فرض انتخاب کنید.';
        }
        if (! array_any($combinations, fn (array $row) => $row['is_active'])) {
            $errors['combinations'] = 'برای نمایش کالا، دست‌کم یک ترکیب فعال لازم است.';
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function validateFiles(array $input, array $colors): array
    {
        $media = [];
        $areas = [];
        $fields = ['photo' => [], 'mockup' => []];
        $defaults = [];
        foreach ($input['media'] as $position => $entry) {
            $color = $entry['color_key'];
            $kind = $entry['kind'];
            $default = (bool) $entry['is_default'];
            if ($color !== null && ! in_array($color, $colors, true)) {
                throw ValidationException::withMessages(["media.$position.color_key" => 'این رنگ را برای کالا انتخاب کنید.']);
            }
            if ($default && ($kind !== 'photo' || isset($defaults[$color ?? '']))) {
                throw ValidationException::withMessages(["media.$position.is_default" => 'برای هر رنگ فقط یک عکس پیش‌فرض انتخاب کنید.']);
            }
            if ($default) {
                $defaults[$color ?? ''] = true;
            }
            $mediaId = (int) $entry['media_id'];
            $fields[$kind]["media.$position.media_id"] = $mediaId;
            $media[] = [
                'color_key' => $color, 'kind' => $kind, 'media_id' => $mediaId,
                'is_default' => (int) $default, 'position' => $position,
            ];
        }
        foreach ($input['print_areas'] as $position => $area) {
            $frame = $area['frame'] ?? null;
            if ($frame && ($frame['x'] + $frame['width'] > 1.000001 || $frame['y'] + $frame['height'] > 1.000001)) {
                throw ValidationException::withMessages(["print_areas.$position.frame" => 'کادر چاپ باید داخل تصویر باشد.']);
            }
            if (2 * $area['safe_margin_mm'] >= min($area['width_mm'], $area['height_mm'])) {
                throw ValidationException::withMessages(["print_areas.$position.safe_margin_mm" => 'حاشیهٔ امن باید از نصف عرض و ارتفاع کمتر باشد.']);
            }
            if ($area['guide_media_id'] !== null) {
                $fields['mockup']["print_areas.$position.guide_media_id"] = (int) $area['guide_media_id'];
            }
            $areas[] = ['name' => $area['name'], 'position' => $position, 'guide_media_id' => $area['guide_media_id'] === null ? null : (int) $area['guide_media_id']]
                + array_map('intval', array_intersect_key($area, array_flip(['width_mm', 'height_mm', 'safe_margin_mm', 'pixel_width', 'pixel_height'])));
        }
        foreach ($fields as $kind => $ids) {
            if ($ids === []) {
                continue;
            }
            $allowed = $this->media->eligible($kind)->whereIntegerInRaw('id', array_values($ids))->orderBy('id')->lockForUpdate()->get();
            $usable = $allowed->filter(fn (Media $file) => Storage::disk($file->disk)->exists($file->path))->pluck('id')->all();
            foreach ($ids as $field => $id) {
                if (! in_array($id, $usable, true)) {
                    throw ValidationException::withMessages([$field => 'این فایل برای این قسمت قابل استفاده نیست.']);
                }
            }
        }

        return [$media, $areas];
    }

    private function saveFiles(int $id, array $media, array $areas, bool $canManageImages): void
    {
        $batches = [
            'catalog_model_media' => [$media, ['media_id', 'color_key', 'is_default', 'kind', 'position']],
            'catalog_model_print_areas' => [$areas, ['guide_media_id', 'position']],
        ];
        foreach ($batches as $table => [$rows, $referenceColumns]) {
            $query = DB::table($table)->where('product_model_id', $id);
            $columns = $table === 'catalog_model_media' ? $referenceColumns
                : [...$referenceColumns, 'name', 'width_mm', 'height_mm', 'safe_margin_mm', 'pixel_width', 'pixel_height'];
            $previous = (clone $query)->orderBy('position')->get($columns)->map(fn (object $row) => (array) $row)->all();
            if ($previous == $rows) {
                continue;
            }
            $references = fn (array $items) => array_values(array_filter(
                array_map(fn (array $row) => array_intersect_key($row, array_flip($referenceColumns)), $items),
                fn (array $row) => ($row['media_id'] ?? $row['guide_media_id'] ?? null) !== null,
            ));
            abort_if(! $canManageImages && $references($previous) != $references($rows), 403);
            $query->delete();
            DB::table($table)->insert(array_map(fn (array $row) => $row + ['product_model_id' => $id], $rows));
        }
    }

    private function present(ProductModel $model): array
    {
        $media = DB::table('catalog_model_media')->where('product_model_id', $model->id)->orderBy('position')
            ->get(['media_id', 'color_key', 'kind', 'is_default']);
        $areas = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->orderBy('position')
            ->get(['name', 'width_mm', 'height_mm', 'safe_margin_mm', 'pixel_width', 'pixel_height', 'guide_media_id']);
        $ids = $media->pluck('media_id')->merge($areas->pluck('guide_media_id'))->filter()->unique()->all();
        $ids = array_merge($ids, array_column($model->raw_settings['extra_photos'] ?? [], 'media_id'), [$model->raw_settings['model_3d_id'] ?? null]);
        $files = Media::query()->whereKey($ids)->get()->keyBy('id');

        return [
            'id' => $model->id, 'slug' => $model->slug, 'version' => $model->raw_version,
            'affected_products' => $model->affectedProducts(),
            'price_revision' => $model->price_revision, 'price_ready' => (bool) $model->price_ready,
            'price_table' => $this->priceTable($model),
            'category_id' => $model->category_id, 'product_type' => $model->product_type, 'status' => $model->raw_status,
            'translations' => (object) $this->translations($model->id), 'combinations' => $this->inventory->present($model),
            'media' => $media->map(fn (object $row) => array_replace((array) $row, [
                'is_default' => (bool) $row->is_default,
                'file' => $files->has($row->media_id) ? $this->media->present($files[$row->media_id]) : null,
            ])),
            'model_3d' => isset($files[$model->raw_settings['model_3d_id'] ?? 0]) ? $this->media->present($files[$model->raw_settings['model_3d_id']]) : null,
            'extra_photos' => array_map(fn ($photo) => $photo + ['file' => isset($files[$photo['media_id']]) ? $this->media->present($files[$photo['media_id']]) : null], $model->raw_settings['extra_photos'] ?? []),
            'print_areas' => $areas->map(fn (object $row, int $index) => (array) $row + ($model->raw_settings['area_details'][$index] ?? []) + [
                'guide' => $files->has($row->guide_media_id) ? $this->media->present($files[$row->guide_media_id]) : null,
            ]),
        ] + $model->raw_settings;
    }

    public static function photoRows(array $ids): Collection
    {
        $rows = DB::table('catalog_model_media as files')->whereIntegerInRaw('files.product_model_id', $ids)
            ->join('media', 'media.id', '=', 'files.media_id')->whereNull('media.deleted_at')->where('media.is_private', false)
            ->where('files.kind', 'photo')->orderByDesc('files.is_default')->orderBy('files.position')->orderBy('files.id')
            ->get(['files.product_model_id', 'files.color_key', 'files.is_default', 'media.disk', 'media.path']);

        return $rows->map(fn (object $row) => (object) ((array) $row + ['url' => (new Media(['disk' => $row->disk, 'path' => $row->path]))->url]));
    }

    private function priceTable(ProductModel $model): ?array
    {
        $table = app(\Modules\Catalog\Services\PriceTables::class)->current($model);
        if (!$table) return null;
        $additions = $table['additions'];
        $table['additions'] = [];
        foreach ($this->inventory->present($model) as $row) {
            $key = json_encode([$row['color_key'], $row['size_key'], $row['values']], JSON_THROW_ON_ERROR);
            $table['additions'][$key] = $additions[hash('sha256', $key)] ?? 0;
        }
        return $table;
    }

    public static function defaultPhoto(Collection $photos): ?object
    {
        return $photos->first(fn (object $row) => $row->is_default && $row->color_key === null)
            ?? $photos->first(fn (object $row) => (bool) $row->is_default)
            ?? $photos->first();
    }
}
