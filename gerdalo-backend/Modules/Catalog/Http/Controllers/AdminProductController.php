<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\{Product, ProductModel};
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogProductAttributes;
use Modules\Catalog\Services\ListingPrice;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\ProductReview;

class AdminProductController
{
    public function __construct(private readonly CatalogProductAttributes $attributes) {}

    public function export()
    {
        return response()->streamDownload(function () {
            $file = fopen('php://output', 'w');
            fwrite($file, "\xEF\xBB\xBF");
            fputcsv($file, ['شناسه', 'نام', 'وضعیت'], ',', '"', '');
            foreach (Product::query()->select('id', 'name', 'status')->lazyById() as $product) {
                $name = preg_match('/^[\s]*[=+\-@]/u', $product->name) ? "'".$product->name : $product->name;
                fputcsv($file, [$product->id, $name, $product->status], ',', '"', '');
            }
            fclose($file);
        }, 'products.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    public function index(Request $request)
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:200'],
            'category_id' => ['sometimes', 'integer', 'exists:catalog_categories,id'],
            'designer_id' => ['sometimes', 'integer', Rule::exists('users', 'id')
                ->whereIn('type', ['customer', 'designer'])->whereNotNull('designer_status')->withoutTrashed()],
            'product_id' => ['sometimes', 'integer', 'min:1'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'inactive'])],
            'display_status' => ['sometimes', Rule::in(['draft', 'pending', 'published', 'rejected', 'inactive'])],
        ]);
        $query = $this->query();
        if (isset($data['category_id'])) $query->where('pm.category_id', $data['category_id']);
        if (isset($data['designer_id'])) $query->where('products.designer_id', $data['designer_id']);
        if (isset($data['product_id'])) $query->whereKey($data['product_id']);
        if (isset($data['status'])) $query->where('products.status', $data['status']);
        if (isset($data['search'])) {
            $term = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($data['search'])).'%';
            $query->whereHas('translations', fn ($translation) => $translation->whereRaw(
                "(name LIKE ? ESCAPE '!' OR title LIKE ? ESCAPE '!' OR slug LIKE ? ESCAPE '!')", [$term, $term, $term]));
        }
        Translations::filter($query, $request, 'product');
        $statusSql = "CASE WHEN products.status = 'inactive' THEN 'inactive'
            WHEN products.review_status = 'pending_review' THEN 'pending'
            WHEN products.review_status = 'rejected' THEN 'rejected' ELSE products.status END";
        $counts = (clone $query)->select([])->selectRaw("$statusSql AS display_status, COUNT(*) AS count")
            ->groupByRaw($statusSql)->pluck('count', 'display_status')->map(fn ($count) => (int) $count);
        if (isset($data['display_status'])) {
            $query->whereRaw("($statusSql) = ?", [$data['display_status']]);
        }
        $stockSql = ProductOffer::stockSql('variant');
        $query->leftJoin('catalog_variants as displayed', fn ($join) => $join->whereRaw('displayed.id = '.ProductOffer::displayVariantSql(false)));
        $original = 'COALESCE('.ProductOffer::unitSql('displayed').', '.ListingPrice::withDesignerShareSql('products.base_price_toman').')';
        $price = ListingPrice::finalSql($original, ListingPrice::discountPercentSql('displayed'));
        $query->selectRaw("$statusSql AS display_status")->selectRaw("COALESCE((
            SELECT SUM($stockSql) FROM catalog_variants AS variant WHERE variant.product_model_id = products.product_model_id
                AND variant.is_active = 1 AND variant.selection_enabled = 1
        ), 0) AS display_stock")->selectRaw("$price AS display_price");
        $page = $query->orderByDesc('products.id')->paginate($data['per_page'] ?? 20);
        $languages = Translations::languages();
        $codes = $languages->pluck('code')->all();
        $translations = Translations::map('product', $page->getCollection()->pluck('id')->all());
        $variants = Translations::variantsByModel($page->getCollection()->pluck('product_model_id')->filter()->unique()->values()->all());
        $page->through(fn ($product) => $this->present($product, $translations[$product->id] ?? [], $variants[$product->product_model_id] ?? [], $codes));

        $designers = DB::table('users')->whereNotNull('designer_status')->whereNull('deleted_at')->orderBy('first_name')
            ->get(['id', 'first_name', 'last_name'])->map(fn ($user) => ['id' => $user->id, 'name' => trim("$user->first_name $user->last_name")]);

        return response()->json([
            'languages' => $languages, 'categories' => $this->categories(), 'products' => $page,
            'counts' => $counts, 'designers' => $designers,
        ]);
    }

    public function show(int $id)
    {
        $product = $this->query()->findOrFail($id);
        $languages = Translations::languages();

        return response()->json(['languages' => $languages, 'categories' => $this->categories(),
            'product' => $this->presentOwner($product, $languages->pluck('code')->all())]);
    }

    public function store(Request $request)
    {
        return $this->write($request, null);
    }

    public function update(Request $request, int $id)
    {
        return $this->write($request, $id);
    }

    private function write(Request $request, ?int $id)
    {
        \App\Support\InputText::normalizeNumbers($request, 'base_price_toman', 'discount_percent');
        $codes = Translations::languages()->pluck('code')->all();
        $data = $request->validate(Translations::rules('product', $codes) + [
            'category_id' => ['required', 'integer', 'exists:catalog_categories,id'],
            'product_type' => ['sometimes', 'nullable', 'string', 'max:100'],
            'base_price_toman' => ['required', 'integer', 'min:0', 'max:9007199254740991'],
            'discount_percent' => ['required', 'integer', 'between:0,100'],
            'status' => ['required', Rule::in(['draft', 'published', 'inactive'])],
            'published_at' => ['nullable', 'date'],
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
        ] + CatalogProductAttributes::RULES);

        return Translations::write('product', $id, $data['translations'], function () use ($request, $id, $data, $codes) {
            $product = $id ? Product::query()->lockForUpdate()->findOrFail($id) : new Product();
            abort_if($product->ready_configuration !== null, 409, 'محصول آماده را از ویزارد خودش ویرایش کنید.');
            abort_if($id && $product->version !== (int) $data['version'], 409, 'Product changed; reload before editing.');
            abort_if($product->review_status !== null && $product->review_status !== ProductReview::APPROVED
                && $product->status !== 'published' && $data['status'] === 'published', 409, 'Review approval is required before publication.');
            $existing = $id ? (Translations::map('product', [$id])[$id] ?? []) : [];
            $changes = Translations::prepare('product', $data['translations'], $existing);
            $combined = $changes + $existing;
            $legacy = Translations::legacyValues($combined, array_keys($combined));
            if (blank($legacy['name'])) {
                $errors = ['translations' => 'A name in at least one language is required.'];
                foreach ($changes as $code => $translation) {
                    if ($translation['status'] !== 'published') continue;
                    foreach (Translations::missing($translation, [], $code) as $field) {
                        $errors["translations.$code.$field"] = "The $field field is required to publish $code.";
                    }
                }
                throw \Illuminate\Validation\ValidationException::withMessages($errors);
            }
            $model = $product->product_model_id ? ProductModel::query()->lockForUpdate()->findOrFail($product->product_model_id) : new ProductModel();
            if (! $model->studio_generated && array_key_exists('product_type', $data)) {
                $model->product_type = $data['product_type'];
            }
            $model->fill([
                'category_id' => $data['category_id'], 'name' => $legacy['name'],
                'slug' => Translations::legacySlug('product_models', $legacy['slug'] ?? null, $model->id),
            ])->save();
            $product->fill([
                'product_model_id' => $model->id, 'name' => $legacy['name'], 'title' => $legacy['title'] ?? $legacy['name'],
                'slug' => Translations::legacySlug('products', $legacy['slug'] ?? null, $product->id),
                'description' => $legacy['description'] ?? null, 'base_price_toman' => $data['base_price_toman'],
                'discount_percent' => $data['discount_percent'], 'status' => $data['status'], 'is_visible' => $data['status'] !== 'inactive',
                'published_at' => $data['status'] === 'published' ? ($data['published_at'] ?? $product->published_at ?? now()) : null,
                'version' => $id ? $product->version + 1 : 1,
            ])->save();
            $this->attributes->replace($product->id, (int) $model->category_id, $data['attributes'] ?? []);
            \Modules\Catalog\Services\DiscountRules::lock();
            \Modules\Catalog\Services\DiscountRules::assertCompatible($product);
            $variants = Translations::variantsByModel([$model->id])[$model->id] ?? [];
            Translations::save($request, $product, 'product', $changes, $existing, $variants);
            app(\Modules\Catalog\Services\PriceTables::class)->refreshProduct($product);

            return response()->json($this->presentOwner($this->query()->findOrFail($product->id), $codes), $id ? 200 : 201);
        });
    }

    private function query()
    {
        return Product::query()->leftJoin('product_models as pm', 'pm.id', '=', 'products.product_model_id')->select('products.*', 'pm.category_id', 'pm.product_type');
    }

    private function presentOwner(Product $product, array $codes): array
    {
        $translations = Translations::map('product', [$product->id])[$product->id] ?? [];
        $variants = $product->product_model_id ? (Translations::variantsByModel([$product->product_model_id])[$product->product_model_id] ?? []) : [];

        return $this->present($product, $translations, $variants, $codes) + [
            'attributes' => $this->attributes->present($product->id, $product->category_id),
        ];
    }

    private function present(Product $product, array $translations, array $variants, array $codes): array
    {
        return [
            'id' => $product->id, 'product_model_id' => $product->product_model_id, 'category_id' => $product->category_id,
            'product_type' => $product->product_type, 'review_status' => $product->review_status,
            'base_price_toman' => (int) $product->base_price_toman, 'discount_percent' => (int) $product->discount_percent,
            'status' => $product->status, 'published_at' => $product->published_at, 'version' => $product->version,
            'is_composed' => $product->ready_configuration !== null, 'display_status' => $product->display_status ?? $product->status,
            'display_stock' => (int) $product->display_stock, 'display_price' => (int) ($product->display_price ?? $product->base_price_toman),
            'photo' => $product->main_image_url, 'designer_id' => $product->designer_id,
            'translations' => (object) $translations, 'translation_completeness' => Translations::completeness($translations, $variants, $codes),
            'created_at' => $product->created_at, 'updated_at' => $product->updated_at,
        ];
    }

    private function categories(): array
    {
        $items = DB::table('catalog_categories')->orderBy('position')->orderBy('id')->get();
        $translations = Translations::map('category', $items->pluck('id')->all());

        return $items->map(fn ($category) => [
            'id' => $category->id, 'is_active' => (bool) $category->is_active, 'published_at' => $category->published_at,
            'translations' => (object) ($translations[$category->id] ?? []),
        ])->all();
    }
}
