<?php

namespace Modules\Catalog\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogProductAttributes;
use Modules\Catalog\Services\TaxonomyMembership;

/** @mixin Product */
final class DesignerProductResource extends DesignerProductSummaryResource
{
    public function toArray(Request $request): array
    {
        $product = $this->resource;

        $product->loadMissing(['productModel:id,product_type,category_id', 'selectedModels:id,name', 'designVersion']);
        $fields = array_flip(['name', 'description', 'slug', 'status', 'published_at']);
        $translations = Translations::map('product', [$product->id])[$product->id] ?? [];

        return parent::toArray($request) + [
            'design' => $product->designVersion,
            'share_toman' => $product->designer_share_toman,
            'design_factor' => $product->design_factor,
            'factor_limit' => (int) (\Illuminate\Support\Facades\DB::table('catalog_factor_approvals')->where('product_id', $product->id)->value('limit') ?? 300),
            'category_id' => $product->productModel?->category_id,
            'attributes' => app(CatalogProductAttributes::class)->present($product->id, $product->productModel?->category_id),
            'model_ids' => $product->selectedModels->modelKeys(),
            'models' => $product->selectedModels->map(fn ($model) => $model->only(['id', 'name'])),
            'translations' => array_map(fn ($row) => array_intersect_key($row, $fields), $translations),
        ] + TaxonomyMembership::productSelections($product);
    }
}
