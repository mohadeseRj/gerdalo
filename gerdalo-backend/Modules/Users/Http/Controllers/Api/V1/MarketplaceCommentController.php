<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Models\BlogComment;

final class MarketplaceCommentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);

        $comments = BlogComment::query()
            ->where('user_id', $request->user()->id)
            ->with(['blog' => fn ($blog) => $blog->publishedInActiveLanguage()->select('id', 'title', 'slug', 'locale')])
            ->latest('created_at')->latest('id')
            ->paginate(12, ['id', 'blog_id', 'parent_id', 'body', 'status', 'created_at'])
            ->through(function (BlogComment $comment) {
                $lines = preg_replace('~<br\s*/?>|</(?:p|li|div)>~i', "\n", $comment->body);

                return [
                    'id' => $comment->id,
                    'body' => trim(html_entity_decode(strip_tags($lines), ENT_QUOTES | ENT_HTML5, 'UTF-8')),
                    'status' => $comment->status,
                    'is_reply' => $comment->parent_id !== null,
                    'created_at' => $comment->created_at,
                    'blog' => $comment->blog?->only(['title', 'slug', 'locale']),
                ];
            });

        return $this->panelPage($comments)->header('Cache-Control', 'private, no-store');
    }
}
