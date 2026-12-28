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
        $counts = [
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
