<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class DesignerProductWorkflow
{
    public function __construct(
        private DesignerModelOptions $options,
        private ProductReview $review,
        private DesignerTerms $terms,
        private CatalogProductAttributes $attributes,
    ) {}

    public function save(Request $request, array $data): Product
    {
        $id = $request->route('product');

        $product = AdminTranslationService::write('product', $id, [], function () use ($request, $data, $id) {
            $owner = $this->lockOwner($request);
            $product = $id ? $this->ownedProducts($owner)->lockForUpdate()->findOrFail($id) : new Product();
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
            $before = $id ? AdminTranslationService::map('product', [(int) $id])[$id] ?? [] : [];
            $changes = AdminTranslationService::prepare('product', $data['translations'], $before);
            $fields = ['name', 'description'];
            $modelChanged = ! $id || $product->selectedModels()->orderBy('product_models.id')->pluck('product_models.id')->all() !== $models->modelKeys();
            $factor = (int) ($data['design_factor'] ?? $product->design_factor ?? 100);
            if ($factor > 300) {
                $limit = DB::table('catalog_factor_approvals')->where('product_id', $product->id)->value('limit');
                if ($factor > $limit || \Modules\Users\Support\MarketplaceIdentity::missing($owner)) {
                    throw ValidationException::withMessages(['design_factor' => 'product.share_range']);
                }
            }
            $changed = $modelChanged || $product->designer_share_toman !== $share || $product->design_version_id !== $designId
                || $factor !== ($product->design_factor ?? 100);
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
                $category = $this->options->category($type, $models->first()?->category_id);
                abort_unless($category, 422, 'No catalog model exists for this type.');
                $anchor = new ProductModel(['category_id' => $category, 'name' => $name, 'slug' => AdminTranslationService::legacySlug('product_models', null), 'product_type' => $type]);
                $anchor->studio_generated = true;
                $anchor->save();
                $product->fill([
                    'designer_id' => $owner->id, 'product_model_id' => $anchor->id,
                    'status' => 'draft', 'review_status' => ProductReview::DRAFT, 'slug' => AdminTranslationService::legacySlug('products', null),
                ]);
            }
            $product->fill([
                'name' => $name, 'title' => $name, 'description' => $combined['fa']['description'] ?? null,
                'design_version_id' => $designId, 'designer_share_toman' => $share,
                'design_factor' => $factor,
                'version' => $id ? $product->version + 1 : 1,
            ]);
            $product->save();
            $attributesChanged = $this->attributes->replace(
                $product->id, $category ?? (int) $product->productModel->category_id, $data['attributes'] ?? [],
            );
            $changed = $changed || $attributesChanged;
            foreach ($changes as $code => &$row) {
                if (blank($row['slug'] ?? null) && filled($row['name'] ?? null)) {
                    $base = AdminTranslationService::normalizeSlug($row['name']) ?: 'product';
                    $slug = mb_substr($base, 0, 170).'-'.$product->id;
                    $row['slug'] = AdminTranslationService::slugOwner('product', $code, $slug, $product->id)
                        ? AdminTranslationService::legacySlug('products', null) : $slug;
                }
            }
            unset($row);
            AdminTranslationService::save($request, $product, 'product', $changes, $before);
            if ($modelChanged) {
                $this->options->sync($product, $models);
            }
            app(PriceTables::class)->refreshProduct($product);
            DiscountRules::lock();
            DiscountRules::assertCompatible($product);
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

        return $product;
    }

    public function updateTaxonomies(Request $request, array $data, Product $product): Product
    {
        $product = DB::transaction(function () use ($request, $data, $product) {
            $owner = $this->lockOwner($request);
            $locked = $this->ownedProducts($owner)->lockForUpdate()->findOrFail($product->id);
            $this->checkVersion($locked, $data);
            TaxonomyMembership::syncProduct($locked, $data, $owner);
            $locked->increment('version');

            return $locked;
        });

        return $product;
    }

    public function submit(Request $request, array $data): Product
    {
        $product = DB::transaction(function () use ($request, $data) {
            $owner = $this->lockOwner($request);
            $product = $this->ownedProducts($owner)->lockForUpdate()->findOrFail($request->route('product'));
            $this->checkVersion($product, $data);
            abort_unless(in_array($product->review_status, [ProductReview::DRAFT, ProductReview::REJECTED], true), 409);
            $this->validateSubmission($owner, $product);
            $this->review->transition($product, $owner, 'submit');
            $product->version++;
            $product->save();

            return $product;
        }, 3);

        return $product;
    }

    public function destroy(Request $request, array $data): void
    {
        DB::transaction(function () use ($request, $data) {
            $owner = $this->lockOwner($request);
            $product = $this->ownedProducts($owner)->lockForUpdate()->findOrFail($request->route('product'));
            $this->checkVersion($product, $data);
            abort_unless(in_array($product->review_status, [ProductReview::DRAFT, ProductReview::REJECTED], true), 409);
            $productId = $product->id;
            $variants = Variant::query()->where('product_model_id', $product->product_model_id);
            abort_if(LogEntry::where('subject_type', 'product')->where('subject_id', $productId)->where('action', 'designer_product.approve')->exists()
                || (clone $variants)->where('stock', '>', 0)->exists()
                || DB::table('inventory_changes')->whereIn('variant_id', $variants->select('id'))->exists()
                || DB::table('product_images')->where('product_id', $productId)->exists()
                || DB::table('product_related')->where('product_id', $productId)->orWhere('related_product_id', $productId)->exists(), 409);
            $subject = ['subject_type' => 'ready', 'subject_id' => $productId];
            abort_if($product->published_at || DB::table('order_lines')->where('product_id', $productId)->exists()
                || DB::table('catalog_reviews')->where($subject)->exists()
                || DB::table('catalog_questions')->where($subject)->exists()
                || DB::table('catalog_sales')->where(['type' => 'ready', 'item_id' => $productId])->exists()
                || DB::table('catalog_co_purchases')->where('product_id', $productId)->orWhere('related_product_id', $productId)->exists()
                || DB::table('catalog_restock_requests')->where('product_id', $productId)->exists()
                || DB::table('cart_lines')->where('product_id', $productId)->exists()
                || DB::table('studio_work_products')->where('product_id', $productId)->exists()
                || DB::table('blog_products')->where('product_id', $productId)->exists()
                || DB::table('model_suspensions')->where('product_id', $productId)->exists(), 409);
            // Filter rows restrict the delete at database level; they describe only this product.
            DB::table('catalog_product_filter_options')->where('product_id', $productId)->delete();
            DB::table('catalog_product_filter_values')->where('product_id', $productId)->delete();
            $product->forceDelete();
        });
    }

    public function decide(Request $request, array $data, string $action): Product
    {
        $product = DB::transaction(function () use ($request, $action, $data) {
            $product = Product::query()->whereNotNull('review_status')->lockForUpdate()->findOrFail($request->route('product'));
            abort_if(DB::table('studio_work_products')->where('product_id', $product->id)->exists(), 409);
            $this->checkVersion($product, $data);
            if ($action === 'approve' && $product->review_status === ProductReview::PENDING) {
                $design = $product->designVersion()->lockForUpdate()->first();
                if ($design && in_array($design->review_status, DesignVersion::UNAVAILABLE_STATES, true)) {
                    throw ValidationException::withMessages(['design_version_id' => 'design.'.$design->review_status]);
                }
                if ($design && ! $design->allowsModels($product->selectedModels()->pluck('product_models.id')->all())) {
                    throw ValidationException::withMessages(['model_ids' => 'product.invalid_models']);
                }
            }
            $this->review->transition($product, $request->user(), $action, $data['reason'] ?? null);
            $product->version++;
            $product->save();

            return $product;
        }, 3);

        return $product;
    }

    public function ownedProducts(User $owner): Builder
    {
        return Product::query()->ownedByDesigner($owner->id)->whereNotNull('review_status')
            ->whereNotIn('id', DB::table('studio_work_products')->select('product_id'));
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
                ->ownedByDesigner($owner->id)->where('product_type', $policy->getKey()))->lockForUpdate()->first();
            if (! $design) {
                $errors['design_version_id'] = 'design.not_owned';
            } elseif (in_array($design->review_status, DesignVersion::UNAVAILABLE_STATES, true)) {
                $errors['design_version_id'] = 'design.'.$design->review_status;
            } elseif (! $design->allowsModels($modelIds)) {
                $errors['model_ids'] = 'product.invalid_models';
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
        if ($product->designer_share_toman === null && ($models->isEmpty() || $models->contains(fn ($model) => !$model->price_ready))) {
            $errors['share_toman'] = 'product.required';
        }
        if (! $modelIds) $errors['model_ids'] = 'product.required';
        if (! $this->terms->hasAcceptedCurrent($owner)) $errors['terms'] = 'product.terms_required';
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }
}
