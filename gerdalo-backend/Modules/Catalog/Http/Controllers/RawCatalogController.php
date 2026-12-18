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
        $photos = $this->photoRows($page->pluck('id')->all())->groupBy('product_model_id');

        return response()->json([
            'items' => $page->map(fn (ProductModel $model) => [
                'id' => $model->id, 'name' => $model->name, 'category_id' => $model->category_id,
                'status' => $model->raw_status, 'price_toman' => $model->price_toman === null ? null : (int) $model->price_toman,
                'stock' => (int) $model->stock, 'photo' => $this->defaultPhoto($photos->get($model->id, collect()))?->url,
            ])->all(),
            'total' => $page->total(), 'counts' => $counts, 'categories' => $this->categories(),
        ]);
    }

    public function form(?int $id = null)
    {
        return response()->json([
            'item' => $id === null ? null : $this->present($this->models()->findOrFail($id)),
            'categories' => $this->categories(), 'languages' => AdminTranslationService::languages(),
            'product_types' => DesignerProductType::query()->orderBy('product_type')->pluck('product_type'),
            'choices' => $this->choices(), 'print_file_max_kb' => config('catalog.raw_models.print_file_max_kb'),
        ]);
    }

    public function save(SaveRawCatalogModelRequest $request, ?int $id = null)
    {
        $input = $request->validated();
        $choices = $this->choices();
        $settings = array_intersect_key($input, array_flip(['color_keys', 'size_keys', 'options']));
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
            $actor = $request->user();
            if ($previous !== $input['status'] && in_array('published', [$previous, $input['status']], true)) {
                abort_unless($actor->can('catalog.products.publish'), 403);
            }
            $texts = array_replace($id === null ? [] : $this->translations($id), $this->cleanTranslations($input['translations']));
            $settings['attributes'] = $this->attributes->normalizeTemplate(
                (int) $input['category_id'], $input['attributes'] ?? [], $model->raw_settings['attributes'] ?? [],
            );
            [$media, $areas] = $this->validateFiles($input, $settings['color_keys']);
            if ($input['status'] === 'published') {
                $this->validatePublication($texts, $media, $rows);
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
            LogService::audit($actor, 'catalog', $id === null ? 'raw_model.create' : 'raw_model.update', [
                'status' => $model->raw_status, 'version' => $model->raw_version,
            ], 'product_model', $model->id);

            return $model;
        }, 3);

        return response()->json($this->present($model), $id === null ? 201 : 200);
    }

    public function library(Request $request)
    {
        $data = $request->validate(['kind' => ['required', Rule::in(['photo', 'mockup'])], 'q' => ['nullable', 'string', 'max:120']]);
        $query = $this->media->eligible($data['kind']);
        if (($search = $data['q'] ?? null) !== null) {
            $query->where('original_filename', 'like', "%$search%");
        }
        $page = $query->latest('id')->paginate(18);

        return response()->json(['items' => $page->map($this->media->present(...))->all(), 'total' => $page->total()]);
    }

    public function upload(Request $request)
    {
        $kind = $request->validate(['kind' => ['required', Rule::in(['photo', 'mockup'])]])['kind'];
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
        $file = $this->media->eligible('mockup')->findOrFail($id);

        return Storage::disk($file->disk)->download($file->path, $file->filename, [
            'Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
        ]);
    }

    public function publicItem(Request $request, string $slug)
    {
        $locale = ContentLocale::fromRequest($request)->locale;
        $model = $this->models()->where('raw_status', 'published')->where('slug', $slug)->firstOrFail();
        $translation = $this->translations($model->id)[$locale] ?? [];
        abort_unless($this->complete($translation), 404);
        $photos = $this->photoRows([$model->id]);
        $default = $this->defaultPhoto($photos);
        abort_unless($default, 404);
        $colors = collect(CatalogVariantOptions::choices('color'))
            ->whereIn('key', $model->raw_settings['color_keys'])->values()->map(fn (array $color) => [
                'key' => $color['key'], 'label' => $color['labels'][$locale] ?? $color['labels']['en'],
                'swatch' => $color['swatch'],
                'photo' => $this->defaultPhoto($photos->where('color_key', $color['key']))?->url,
            ]);

        return response()->json([
            'name' => $translation['name'], 'description' => $translation['description'],
            'seo_title' => $translation['seo_title'], 'seo_description' => $translation['seo_description'],
            'photo' => $default->url, 'colors' => $colors,
        ])->header('Cache-Control', 'no-store');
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
            ->selectRaw('category.id, COALESCE(translation.name, category.name) AS name')->get()->all();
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

    private function validatePublication(array $texts, array $media, array $combinations): void
    {
        $errors = [];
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
        $files = Media::query()->whereKey($ids)->get()->keyBy('id');

        return [
            'id' => $model->id, 'slug' => $model->slug, 'version' => $model->raw_version,
            'category_id' => $model->category_id, 'product_type' => $model->product_type, 'status' => $model->raw_status,
            'translations' => (object) $this->translations($model->id), 'combinations' => $this->inventory->present($model),
            'media' => $media->map(fn (object $row) => array_replace((array) $row, [
                'is_default' => (bool) $row->is_default,
                'file' => $files->has($row->media_id) ? $this->media->present($files[$row->media_id]) : null,
            ])),
            'print_areas' => $areas->map(fn (object $row) => (array) $row + [
                'guide' => $files->has($row->guide_media_id) ? $this->media->present($files[$row->guide_media_id]) : null,
            ]),
        ] + $model->raw_settings;
    }

    private function photoRows(array $ids): Collection
    {
        $rows = DB::table('catalog_model_media as files')->whereIntegerInRaw('files.product_model_id', $ids)
            ->join('media', 'media.id', '=', 'files.media_id')->whereNull('media.deleted_at')->where('media.is_private', false)
            ->where('files.kind', 'photo')->orderByDesc('files.is_default')->orderBy('files.position')->orderBy('files.id')
            ->get(['files.product_model_id', 'files.color_key', 'files.is_default', 'media.disk', 'media.path']);

        return $rows->map(fn (object $row) => (object) ((array) $row + ['url' => (new Media(['disk' => $row->disk, 'path' => $row->path]))->url]));
    }

    private function defaultPhoto(Collection $photos): ?object
    {
        return $photos->first(fn (object $row) => $row->is_default && $row->color_key === null)
            ?? $photos->first(fn (object $row) => (bool) $row->is_default)
            ?? $photos->first();
    }
}
