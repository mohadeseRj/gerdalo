<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\ProductOffer;
use Modules\Users\Http\Requests\Api\V1\UpdateDesignerProfileRequest;
use Modules\Users\Http\Requests\Api\V1\UpdateOwnDesignerProfileRequest;
use Modules\Users\Http\Resources\Api\V1\DesignerProfileResource;
use Modules\Users\Models\User;
use Modules\Users\Services\DesignerProfileEditor;

final class DesignerProfileController extends Controller
{
    public function own(Request $request): JsonResponse
    {
        return $this->panelData((new DesignerProfileResource($request->user()))->resolve($request));
    }

    public function updateOwn(UpdateOwnDesignerProfileRequest $request, DesignerProfileEditor $editor): JsonResponse
    {
        $saved = $editor->updateOwn($request, $request->validated());

        return $this->panelData((new DesignerProfileResource($saved))->resolve($request));
    }

    public function updateByAdmin(UpdateDesignerProfileRequest $request, string $id, DesignerProfileEditor $editor): JsonResponse
    {
        $owner = $editor->updateByAdmin($request, $request->validated(), $id);

        return $this->panelData((new DesignerProfileResource($owner))->resolve($request));
    }

    public function dashboard(Request $request): JsonResponse
    {
        $id = $request->user()->id;
        $counts = Product::query()->ownedByDesigner($id)->toBase()
            ->selectRaw('review_status, COUNT(*) AS quantity')->groupBy('review_status')->pluck('quantity', 'review_status');
        $published = ProductOffer::visibleProducts()->where('products.designer_id', $id)
            ->whereExists(function ($query) {
                $query->from('content_translations as translation')
                    ->join('languages', 'languages.code', '=', 'translation.locale')
                    ->whereColumn('translation.product_id', 'products.id')->where('languages.is_active', true);
                ContentLocale::constrainPublished($query, 'translation');
            })->count();

        return $this->panelData([
            'total' => (int) $counts->sum(), 'published' => $published,
            'draft' => (int) $counts->get('draft', 0), 'pending_review' => (int) $counts->get('pending_review', 0),
            'approved' => (int) $counts->get('approved', 0), 'rejected' => (int) $counts->get('rejected', 0),
        ]);
    }
}
