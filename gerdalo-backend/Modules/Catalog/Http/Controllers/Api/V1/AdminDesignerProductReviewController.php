<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Http\Requests\Api\V1\DesignerProductReviewIndexRequest;
use Modules\Catalog\Http\Resources\Api\V1\DesignerProductResource;
use Modules\Catalog\Http\Resources\Api\V1\DesignerProductSummaryResource;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\ProductReview;

final class AdminDesignerProductReviewController extends Controller
{
    public function index(DesignerProductReviewIndexRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $query = Product::query()->where('review_status', $filters['status'] ?? ProductReview::PENDING)
            ->whereNotIn('id', \Illuminate\Support\Facades\DB::table('studio_work_products')->select('product_id'))
            ->with(['productModel:id,product_type', 'designer:id,first_name,last_name']);
        if (isset($filters['designer_id'])) $query->where('designer_id', $filters['designer_id']);
        if (isset($filters['from'])) $query->whereDate('review_submitted_at', '>=', $filters['from']);
        if (isset($filters['to'])) $query->whereDate('review_submitted_at', '<=', $filters['to']);
        if (isset($filters['product_type'])) {
            $query->whereHas('productModel', fn ($query) => $query->where('product_type', $filters['product_type']));
        }
        if (isset($filters['designer'])) {
            $pattern = $this->containsPattern($filters['designer']);
            $query->whereHas('designer', fn ($query) => $query->whereRaw("(first_name LIKE ? ESCAPE '!' OR last_name LIKE ? ESCAPE '!')", [$pattern, $pattern]));
        }
        if (isset($filters['q'])) {
            $pattern = $this->containsPattern($filters['q']);
            $query->where(fn ($query) => $query->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereHas('translations', fn ($query) => $query->whereRaw("(name LIKE ? ESCAPE '!' OR slug LIKE ? ESCAPE '!')", [$pattern, $pattern])));
        }
        $page = $query->latest('review_submitted_at')->latest('id')->paginate(20)
            ->through(fn (Product $product) => (new DesignerProductSummaryResource($product))->resolve($request) + ['designer' => $this->designer($product)]);

        return $this->panelPage($page);
    }

    public function show(Request $request, int $product): JsonResponse
    {
        $owner = Product::query()->whereNotNull('review_status')
            ->whereNotIn('id', \Illuminate\Support\Facades\DB::table('studio_work_products')->select('product_id'))
            ->with('designer:id,first_name,last_name')->findOrFail($product);
        $item = (new DesignerProductResource($owner))->resolve($request);

        return $this->panelData($item + [
            'designer' => $this->designer($owner), 'publication_status' => $owner->status,
            'design_factor' => $owner->design_factor,
            'variants' => ProductOffer::variants($owner->id, new ContentLocale('fa'), withShare: true),
        ]);
    }

    private function designer(Product $product): array
    {
        return ['id' => $product->designer_id, 'name' => trim($product->designer?->first_name.' '.$product->designer?->last_name)];
    }
}
