<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\ProductReview;

final class AdminDesignerProductReviewController extends Controller
{
    public function index(Request $request, DesignerProductController $products): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:150'],
            'designer' => ['nullable', 'string', 'max:150'],
            'designer_id' => ['nullable', 'integer', 'min:1'],
            'product_type' => ['nullable', 'string', 'max:255'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', Rule::when($request->filled('from'), 'after_or_equal:from')],
            'status' => ['nullable', Rule::in(ProductReview::STATES)],
        ]);
        $query = Product::query()->where('review_status', $filters['status'] ?? ProductReview::PENDING)
            ->with(['productModel:id,product_type', 'designer:id,first_name,last_name']);
        if (isset($filters['designer_id'])) $query->where('designer_id', $filters['designer_id']);
        if (isset($filters['from'])) $query->whereDate('review_submitted_at', '>=', $filters['from']);
        if (isset($filters['to'])) $query->whereDate('review_submitted_at', '<=', $filters['to']);
        if (isset($filters['product_type'])) {
            $query->whereHas('productModel', fn ($query) => $query->where('product_type', $filters['product_type']));
        }
        if (isset($filters['designer'])) {
            $pattern = $this->pattern($filters['designer']);
            $query->whereHas('designer', fn ($query) => $query->whereRaw("(first_name LIKE ? ESCAPE '!' OR last_name LIKE ? ESCAPE '!')", [$pattern, $pattern]));
        }
        if (isset($filters['q'])) {
            $pattern = $this->pattern($filters['q']);
            $query->where(fn ($query) => $query->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereHas('translations', fn ($query) => $query->whereRaw("(name LIKE ? ESCAPE '!' OR slug LIKE ? ESCAPE '!')", [$pattern, $pattern])));
        }
        $page = $query->latest('review_submitted_at')->latest('id')->paginate(20)
            ->through(fn (Product $product) => $products->summary($product) + ['designer' => $this->designer($product)]);

        return response()->json($page);
    }

    public function show(int $product, DesignerProductController $products): JsonResponse
    {
        $owner = Product::query()->whereNotNull('review_status')
            ->with('designer:id,first_name,last_name')->findOrFail($product);
        $item = $products->detail($owner);

        return response()->json(['data' => $item + [
            'designer' => $this->designer($owner), 'publication_status' => $owner->status,
            'variants' => ProductOffer::variants($owner->id, new ContentLocale('fa')),
        ]]);
    }

    private function designer(Product $product): array
    {
        return ['id' => $product->designer_id, 'name' => trim($product->designer?->first_name.' '.$product->designer?->last_name)];
    }

    private function pattern(string $query): string
    {
        return '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $query).'%';
    }
}
