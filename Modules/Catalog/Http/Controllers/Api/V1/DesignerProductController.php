<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\DesignerModelOptions;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\ProductReview;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class DesignerProductController extends Controller
{
    public function __construct(private DesignerModelOptions $options, private ProductReview $review, private DesignerTerms $terms) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['status' => ['sometimes', Rule::in(ProductReview::STATES)]]);
        $page = $this->owned($request)->with('productModel:id,product_type')->latest('id')
            ->when(isset($data['status']), fn ($query) => $query->where('review_status', $data['status']))
            ->paginate(20)->through(fn (Product $product) => $this->summary($product));

        return response()->json($page);
    }

    public function choices(Request $request): JsonResponse
    {
        $input = $request->validate(['product_type' => ['required', 'string', Rule::exists('designer_product_types', 'product_type')]]);
        $models = $this->options->eligible($input['product_type'])->get()->map(fn ($model) => [
            'id' => $model->id, 'name' => $model->name,
            'variants' => $model->variants->map(fn (Variant $variant) => [
                'id' => $variant->id, 'name' => implode(' · ', array_filter([$variant->model, $variant->color, $variant->size])) ?: $variant->sku,
                'base_price_toman' => $variant->price_toman,
            ]),
        ]);

        return response()->json(['data' => $models]);
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->detail($this->owned($request)->findOrFail($request->route('product')))]);
    }

    public function save(Request $request): JsonResponse
    {
        $id = $request->route('product');
        $rules = Translations::rules('product', ['fa', 'en']);
        foreach (['fa', 'en'] as $locale) {
            $rules["translations.$locale"] = ['sometimes', 'array:name,description'];
        }
        $data = $request->validate($rules + [
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'product_type' => [$id ? 'prohibited' : 'required', 'string', Rule::exists('designer_product_types', 'product_type')],
            'design_version_id' => ['present', 'nullable', 'integer', 'min:1'],
            'share_toman' => ['present', 'nullable', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
            'model_ids' => ['present', 'array'],
            'model_ids.*' => ['integer', 'min:1', 'distinct'],
        ] + $this->taxonomyRules());

        $product = Translations::write('product', $id, [], function () use ($request, $data, $id) {
            $owner = $this->lockOwner($request);
            $product = $id ? $this->owned($request)->lockForUpdate()->findOrFail($id) : new Product();
            if ($id) {
                $this->checkVersion($product, $data);
                abort_if($product->review_status === ProductReview::PENDING, 409);
            }
            $type = $id ? $product->productModel->product_type : $data['product_type'];
            $policy = DesignerProductType::query()->lockForUpdate()->findOrFail($type);
            $models = $this->options->eligible($type)->whereIn('id', $data['model_ids'])->get();
            $share = $data['share_toman'] === null ? null : (int) $data['share_toman'];
            $designId = $data['design_version_id'] === null ? null : (int) $data['design_version_id'];
            $errors = $this->inputErrors($owner, $policy, $designId, $share, $data['model_ids'], $models);
            if ($errors) {
                throw ValidationException::withMessages($errors);
            }
            $before = $id ? Translations::map('product', [(int) $id])[$id] ?? [] : [];
            $changes = Translations::prepare('product', $data['translations'], $before);
            $fields = ['name', 'description'];
            $modelChanged = ! $id || $product->selectedModels()->orderBy('product_models.id')->pluck('product_models.id')->all() !== $models->modelKeys();
            $changed = $modelChanged || $product->designer_share_toman !== $share || $product->design_version_id !== $designId;
            foreach ($changes as $code => &$row) {
                $old = $before[$code] ?? [];
                foreach ($fields as $field) {
                    $changed = $changed || ($row[$field] ?? null) !== ($old[$field] ?? null);
                }
                $row['title'] = $row['name'] ?? null;
            }
            unset($row);
            $combined = $changes + $before;
            $name = $combined['fa']['name'] ?? $combined['en']['name'] ?? 'پیش‌نویس طراح';

            if (! $id) {
                $category = $models->first()?->category_id ?? ProductModel::query()->where('product_type', $type)
                    ->where('studio_generated', false)->value('category_id');
                abort_unless($category, 422, 'No catalog model exists for this type.');
                $anchor = new ProductModel(['category_id' => $category, 'name' => $name, 'slug' => Translations::legacySlug('product_models', null), 'product_type' => $type]);
                $anchor->studio_generated = true;
                $anchor->save();
                $product->fill([
                    'designer_id' => $owner->id, 'product_model_id' => $anchor->id,
                    'status' => 'draft', 'review_status' => ProductReview::DRAFT, 'slug' => Translations::legacySlug('products', null),
                ]);
            }
            $product->fill([
                'name' => $name, 'title' => $name, 'description' => $combined['fa']['description'] ?? null,
                'design_version_id' => $designId, 'designer_share_toman' => $share,
                'version' => $id ? $product->version + 1 : 1,
            ]);
            $product->save();
            foreach ($changes as $code => &$row) {
                if (blank($row['slug'] ?? null) && filled($row['name'] ?? null)) {
                    $base = Translations::normalizeSlug($row['name']) ?: 'product';
                    $slug = mb_substr($base, 0, 170).'-'.$product->id;
                    $row['slug'] = Translations::slugOwner('product', $code, $slug, $product->id)
                        ? Translations::legacySlug('products', null) : $slug;
                }
            }
            unset($row);
            Translations::save($request, $product, 'product', $changes, $before);
            if ($modelChanged) {
                $this->options->sync($product, $models);
            }
            if ($share !== null && Variant::query()->where('product_model_id', $product->product_model_id)
                ->where('selection_enabled', true)->max('price_toman') > DesignerProductType::MAX_PRICE - $share) {
                throw ValidationException::withMessages(['share_toman' => 'product.share_range']);
            }
            if ($changed && $product->review_status === ProductReview::APPROVED) {
                $this->validateSubmission($owner, $product);
                $this->review->transition($product, $owner, 'edit_approved');
                $product->save();
            } elseif ($changed && $product->review_status === ProductReview::REJECTED) {
                $this->review->transition($product, $owner, 'edit_rejected');
                $product->save();
            }
            TaxonomyMembership::syncProduct($product, $data, $owner);

            return $product;
        });

        return response()->json(['data' => $this->detail($product)], $id ? 200 : 201);
    }

    public function updateTaxonomies(Request $request): JsonResponse
    {
        $product = $this->owned($request)->findOrFail($request->route('product'));
        $data = $request->validate($this->taxonomyRules() + ['version' => ['required', 'integer', 'min:1']]);
        $product = DB::transaction(function () use ($request, $data, $product) {
            $owner = $this->lockOwner($request);
            $locked = $this->owned($request)->lockForUpdate()->findOrFail($product->id);
            $this->checkVersion($locked, $data);
            TaxonomyMembership::syncProduct($locked, $data, $owner);
            $locked->increment('version');

            return $locked;
        });

        return response()->json(['data' => $this->detail($product)]);
    }

    private function taxonomyRules(): array
    {
        return [
            'collection_ids' => ['sometimes', 'array', 'list', 'max:'.config('catalog.taxonomies.designer_collections')],
            'collection_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'tag_ids' => ['sometimes', 'array', 'list', 'max:'.config('catalog.taxonomies.designer_tags')],
            'tag_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
        ];
    }

    public function submit(Request $request): JsonResponse
    {
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $product = DB::transaction(function () use ($request, $data) {
            $owner = $this->lockOwner($request);
            $product = $this->owned($request)->lockForUpdate()->findOrFail($request->route('product'));
            $this->checkVersion($product, $data);
            abort_unless(in_array($product->review_status, [ProductReview::DRAFT, ProductReview::REJECTED], true), 409);
            $this->validateSubmission($owner, $product);
            $this->review->transition($product, $owner, 'submit');
            $product->version++;
            $product->save();

            return $product;
        }, 3);

        return response()->json(['data' => $this->detail($product)]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        DB::transaction(function () use ($request, $data) {
            $this->lockOwner($request);
            $product = $this->owned($request)->lockForUpdate()->findOrFail($request->route('product'));
            $this->checkVersion($product, $data);
            abort_unless(in_array($product->review_status, [ProductReview::DRAFT, ProductReview::REJECTED], true), 409);
            $productId = $product->id;
            $variants = Variant::query()->where('product_model_id', $product->product_model_id);
            abort_if(LogEntry::where('subject_type', 'product')->where('subject_id', $productId)->where('action', 'designer_product.approve')->exists()
                || (clone $variants)->where('stock', '>', 0)->exists()
                || DB::table('inventory_changes')->whereIn('variant_id', $variants->select('id'))->exists()
                || DB::table('product_images')->where('product_id', $productId)->exists()
                || DB::table('product_related')->where('product_id', $productId)->orWhere('related_product_id', $productId)->exists(), 409);
            $product->delete();
        });

        return response()->json(null, 204);
    }

    public function decide(Request $request): JsonResponse
    {
        $action = $request->route('action');
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'reason' => [$action === 'reject' ? 'required' : 'nullable', 'string', 'max:2000'],
        ]);
        $product = DB::transaction(function () use ($request, $action, $data) {
            $product = Product::query()->whereNotNull('review_status')->lockForUpdate()->findOrFail($request->route('product'));
            $this->checkVersion($product, $data);
            if ($action === 'approve' && $product->review_status === ProductReview::PENDING && $product->designVersion()->lockForUpdate()->first()?->review_status === 'rejected') {
                throw ValidationException::withMessages(['design_version_id' => 'design.rejected']);
            }
            $this->review->transition($product, $request->user(), $action, $data['reason'] ?? null);
            $product->version++;
            $product->save();

            return $product;
        }, 3);

        return response()->json(['data' => $this->detail($product)]);
    }

    public function summary(Product $product): array
    {
        return $product->only(['id', 'name', 'review_status', 'review_reason', 'review_submitted_at', 'reviewed_at', 'version', 'updated_at'])
            + ['product_type' => $product->productModel?->product_type];
    }

    public function detail(Product $product): array
    {
        $product->loadMissing(['productModel:id,product_type', 'selectedModels:id,name', 'designVersion']);
        $fields = array_flip(['name', 'description', 'slug', 'status', 'published_at']);
        $translations = Translations::map('product', [$product->id])[$product->id] ?? [];

        return $this->summary($product) + [
            'design' => $product->designVersion,
            'share_toman' => $product->designer_share_toman,
            'model_ids' => $product->selectedModels->modelKeys(),
            'models' => $product->selectedModels->map(fn ($model) => $model->only(['id', 'name'])),
            'translations' => array_map(fn ($row) => array_intersect_key($row, $fields), $translations),
        ] + TaxonomyMembership::productSelections($product);
    }

    private function owned(Request $request)
    {
        return Product::query()->where('designer_id', $request->user()->id)->whereNotNull('review_status');
    }

    private function lockOwner(Request $request): User
    {
        $owner = User::query()->lockForUpdate()->findOrFail($request->user()->id);
        abort_unless(DesignerAccess::allowsPanel($owner), 403);

        return $owner;
    }

    private function checkVersion(Product $product, array $data): void
    {
        abort_unless($product->version === (int) $data['version'], 409);
    }

    private function inputErrors(User $owner, DesignerProductType $policy, ?int $designId, ?int $share, array $modelIds, $models): array
    {
        $errors = [];
        if ($designId !== null) {
            $design = DesignVersion::whereKey($designId)->whereHas('design', fn ($query) => $query
                ->where('designer_id', $owner->id)->where('product_type', $policy->getKey()))->first();
            if (! $design) {
                $errors['design_version_id'] = 'design.not_owned';
            } elseif ($design->review_status === 'rejected') {
                $errors['design_version_id'] = 'design.rejected';
            } elseif (! Storage::disk(DesignFiles::DISK)->exists($design->original_path)
                || ! Storage::disk(DesignFiles::DISK)->exists($design->preview_path)) {
                $errors['design_version_id'] = 'design.missing';
            }
        }
        if ($share !== null && ($share < $policy->share_min_toman || $share > $policy->share_max_toman
            || $models->flatMap(fn ($model) => $model->variants)->max('price_toman') > DesignerProductType::MAX_PRICE - $share)) {
            $errors['share_toman'] = 'product.share_range';
        }
        if ($models->count() !== count($modelIds)) {
            $errors['model_ids'] = 'product.invalid_models';
        }

        return $errors;
    }

    private function validateSubmission(User $owner, Product $product): void
    {
        $type = $product->productModel->product_type;
        $policy = DesignerProductType::query()->lockForUpdate()->findOrFail($type);
        $modelIds = $product->selectedModels()->pluck('product_models.id')->all();
        $models = $this->options->eligible($type)->whereIn('id', $modelIds)->get();
        $errors = $this->inputErrors($owner, $policy, $product->design_version_id, $product->designer_share_toman, $modelIds, $models);
        $fa = $product->translations()->where('locale', 'fa')->first();
        foreach (['name' => $fa?->name, 'description' => $fa?->description] as $field => $value) {
            if (! preg_match('/[^\s\p{Z}]/u', html_entity_decode(strip_tags($value ?? ''), ENT_QUOTES, 'UTF-8'))) {
                $errors["translations.fa.$field"] = 'product.required';
            }
        }
        if ($product->design_version_id === null) $errors['design_version_id'] = 'product.required';
        if ($product->designer_share_toman === null) $errors['share_toman'] = 'product.required';
        if (! $modelIds) $errors['model_ids'] = 'product.required';
        if (! $this->terms->hasAcceptedCurrent($owner)) $errors['terms'] = 'product.terms_required';
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }
}
