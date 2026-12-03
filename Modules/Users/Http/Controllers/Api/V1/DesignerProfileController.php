<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\PublicTaxonomy;
use Modules\Users\Http\Requests\Api\V1\UpdateDesignerProfileRequest;
use Modules\Users\Http\Requests\Api\V1\UpdateOwnDesignerProfileRequest;
use Modules\Users\Http\Resources\Api\V1\DesignerProfileResource;
use Modules\Users\Models\User;
use Modules\Users\Services\DesignerProfileEditor;
use Modules\Users\Support\DesignerAccess;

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

    public function publicProfile(Request $request, string $slug): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:10000']]);
        $query = DB::table('users')->where('users.type', User::TYPE_DESIGNER)->whereNull('users.deleted_at')
            ->whereIn('users.designer_status', [DesignerAccess::APPROVED, DesignerAccess::DISABLED]);
        $locale->join($query, 'designer', 'users.id', 'dt');
        $profile = $query->where('dt.slug', $slug)->first(['users.id', 'users.avatar_id', 'dt.name', 'dt.slug', 'dt.description']);
        abort_unless($profile, 404);
        $avatar = (new User(['avatar_id' => $profile->avatar_id]))->getAvatarForApi();
        $profile->avatar = $avatar ? ['url' => $avatar['url']] : null;
        unset($profile->avatar_id);
        $profile->description = CatalogHtmlSanitizer::forDisplay($profile->description);

        $alternates = DB::table('content_translations as dt')->join('languages', 'languages.code', '=', 'dt.locale')
            ->where('dt.designer_id', $profile->id)->where('languages.is_active', true)->whereNotNull('dt.slug');
        ContentLocale::constrainPublished($alternates, 'dt');

        $products = ProductOffer::query($locale)->where('products.designer_id', $profile->id)
            ->orderByDesc('products.published_at')->orderByDesc('products.id')->paginate(20, page: $data['page'] ?? 1);
        $products->through(fn ($row) => $locale->present(ProductOffer::present($row)));

        return $this->panelData([
            'profile' => $profile, 'locales' => $alternates->pluck('dt.slug', 'dt.locale'), 'products' => $products,
            'collections' => PublicTaxonomy::links('collection', $locale, designerId: $profile->id),
        ])->header('Cache-Control', 'no-store');
    }
}
