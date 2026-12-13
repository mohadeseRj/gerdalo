<?php

namespace Modules\Catalog\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Catalog\Models\Product;

/** @mixin Product */
class DesignerProductSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $product = $this->resource;

        return $product->only(['id', 'name', 'review_status', 'review_reason', 'review_submitted_at', 'reviewed_at', 'version', 'updated_at'])
            + ['product_type' => $product->productModel?->product_type];
    }
}
