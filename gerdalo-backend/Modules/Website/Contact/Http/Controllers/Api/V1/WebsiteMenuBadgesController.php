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
        $contactForm = Contact::unread()->count();
        $blogComments = BlogComment::pending()->count();

        return $this->successResponse(
            [
                'contact_form' => $contactForm,
                'blog_comments' => $blogComments,
            ],
            'SUCCESS',
            'Menu badge counts retrieved.'
        );
    }
}
