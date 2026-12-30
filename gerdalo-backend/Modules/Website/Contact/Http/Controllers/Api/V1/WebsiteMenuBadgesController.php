<?php

namespace Modules\Website\Contact\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Website\Blog\Models\BlogComment;
use Modules\Website\Contact\Models\Contact;

/**
 * Returns pending counts for menu badges (contact form unread, blog comments pending).
 * Website editors only.
 */
class WebsiteMenuBadgesController extends BaseApiController
{
    use ApiResponse;

    public function __invoke(): JsonResponse
    {
        $user = auth()->user();
        $waiting = app(\Modules\Catalog\Services\Reports\AdminDashboard::class)->waiting($user);
        // Studio works already count under designs, so the review queue does not repeat them.
        $studio = isset($waiting['review']) && $user->can('designers.designs.view')
            ? \Modules\Catalog\Models\StudioWork::where('status', 'pending_review')->count() : 0;
        $counts = [
            'orders' => ($waiting['review_orders'] ?? 0) + ($waiting['ship_orders'] ?? 0) + ($waiting['refund'] ?? 0) + ($waiting['delivery'] ?? 0) + ($waiting['payment'] ?? 0),
            'design_orders' => $waiting['design'] ?? 0,
            'reviews' => max(0, ($waiting['review'] ?? 0) - $studio),
            'settlements' => $waiting['payout'] ?? 0,
            'stock' => $waiting['stock'] ?? 0,
            'contact_form' => $user->can('contact.view') ? Contact::unread()->count() : 0,
            'blog_comments' => $user->can('blog.comments.view') ? BlogComment::pending()->count() : 0,
            'designers' => $user->can('designers.view') ? \Modules\Users\Models\User::designers()->where('designer_status', 'pending_review')->count() : 0,
            'products' => $user->can('designers.products.view') ? \Modules\Catalog\Models\Product::where('review_status', 'pending_review')->count() : 0,
            'designs' => $user->can('designers.designs.view') ? \Modules\Catalog\Models\DesignVersion::whereNull('review_status')
                ->where('version', \Illuminate\Support\Facades\DB::table('design_versions as v')->selectRaw('MAX(v.version)')
                    ->whereColumn('v.design_id', 'design_versions.design_id'))->count()
                + \Modules\Catalog\Models\StudioWork::where('status', 'pending_review')->count() : 0,
        ];

        return $this->successResponse(
            $counts,
            'SUCCESS',
            'Menu badge counts retrieved.'
        );
    }
}
