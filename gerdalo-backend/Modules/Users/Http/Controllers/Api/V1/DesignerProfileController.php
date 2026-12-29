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
        return $this->panelData((new DesignerProfileResource($request->user()->refresh()))->resolve($request));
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

    public function template(int $model, int $index)
    {
        $area = \Modules\Catalog\Services\Orders\DesignJobs::areas($model)[$index] ?? null;
        abort_unless($area, 404);
        $width = $area['width_mm'];
        $height = $area['height_mm'];
        $margin = $area['safe_margin_mm'];
        abort_if(min($width, $height) <= 2 * $margin || $margin < 0, 422);
        $pdf = new \Mpdf\Mpdf(['format' => [$width, $height], 'margin_top' => 0, 'margin_bottom' => 0,
            'margin_left' => 0, 'margin_right' => 0, 'orientation' => $width > $height ? 'L' : 'P']);
        $pdf->SetLineWidth(0.2);
        $pdf->Rect(0.1, 0.1, $width - 0.2, $height - 0.2);
        $pdf->SetDrawColor(180, 0, 0);
        $pdf->Rect($margin, $margin, $width - 2 * $margin, $height - 2 * $margin);

        return response($pdf->Output('', 'S'), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=template-$model-$index.pdf",
        ]);
    }

    public function sales(Request $request, \Modules\Users\Services\StudioSales $sales): JsonResponse
    {
        $data = $request->validate([
            'days' => 'sometimes|in:7,30,90,all,custom',
            'start' => 'required_if:days,custom|date_format:Y-m-d|before_or_equal:end',
            'end' => 'required_if:days,custom|date_format:Y-m-d|before_or_equal:today',
            'group' => 'sometimes|in:day,month',
        ]);

        return $this->panelData($sales->report($request->user()->id, $data));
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
