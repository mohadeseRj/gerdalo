<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Log\Services\LogService;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogComment;
use Modules\Website\Blog\Models\BlogCommentLike;

class BlogCommentRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected LogService $logService
    ) {}

    /** Max body length for rich text content */
    private const MAX_BODY_LENGTH = 50000;

    /** Max comment submissions per IP per minute */
    private const RATE_LIMIT_IP_ATTEMPTS = 5;

    private const RATE_LIMIT_IP_DECAY = 60;

    /** Max comment submissions per email per hour */
    private const RATE_LIMIT_EMAIL_ATTEMPTS = 10;

    private const RATE_LIMIT_EMAIL_DECAY = 3600;

    /**
     * Public: submit a guest comment (no auth). Always stores as guest (user_id null).
     * New comments get status pending.
     */
    public function store(Request $request): JsonResponse
    {
        $ip = $request->ip() ?? '0.0.0.0';
        $email = strtolower(trim((string) $request->input('email', '')));
        $ipKey = 'blog-comment:ip:' . $ip;
        $emailKey = $email !== '' ? 'blog-comment:email:' . $email : null;

        if (RateLimiter::tooManyAttempts($ipKey, self::RATE_LIMIT_IP_ATTEMPTS)) {
            return $this->errorResponse(
                'TOO_MANY_REQUESTS',
                'Too many comments from this IP. Please try again later.',
                429
            );
        }

        if ($emailKey !== null && RateLimiter::tooManyAttempts($emailKey, self::RATE_LIMIT_EMAIL_ATTEMPTS)) {
            return $this->errorResponse(
                'TOO_MANY_REQUESTS',
                'Too many comments for this email. Please try again later.',
                429
            );
        }

        try {
            $blogId = (int) $request->input('blog_id');
            $blog = Blog::published()->find($blogId);
            if (! $blog) {
                return $this->errorResponse('BLOG_NOT_FOUND', 'Blog not found.', 404);
            }

            $name = trim((string) $request->input('name'));
            if ($name === '') {
                $name = 'Guest';
            }

            $parentId = $request->input('parent_id');
            if ($parentId !== null && $parentId !== '') {
                $parent = BlogComment::where('blog_id', $blogId)->find((int) $parentId);
                if (! $parent) {
                    return $this->errorResponse('PARENT_NOT_FOUND', 'Parent comment not found.', 422);
                }
                // Only allow one reply level: attach to root if parent is already a reply.
                $parentId = $parent->parent_id ?: $parent->id;
            } else {
                $parentId = null;
            }

            $comment = BlogComment::create([
                'blog_id' => $blogId,
                'parent_id' => $parentId,
                'user_id' => null,
                'email' => $email,
                'name' => $name,
                'last_name' => '',
                'body' => $request->input('body'),
                'status' => BlogComment::STATUS_PENDING,
            ]);

            RateLimiter::hit($ipKey, self::RATE_LIMIT_IP_DECAY);
            if ($emailKey !== null) {
                RateLimiter::hit($emailKey, self::RATE_LIMIT_EMAIL_DECAY);
            }

            return $this->successResponse(
                ['id' => $comment->id, 'status' => $comment->status],
                'COMMENT_SUBMITTED',
                'Thank you for your comment. It will be reviewed before publishing.',
                201
            );
        } catch (\Exception $e) {
            Log::error('Blog comment store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to submit comment.', 500);
        }
    }

    /**
     * Public: list comments for a blog. Only approved, not soft-deleted. Blog must be published.
     */
    public function indexForBlog(Request $request, int $blogId): JsonResponse
    {
        try {
            $blog = Blog::published()->find($blogId);
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }

            $perPage = $this->getPerPage($request->get('per_page'));
            $query = BlogComment::approved()
                ->whereNull('parent_id')
                ->with([
                    'user.avatar:id,path,disk',
                    'replies' => function ($q) {
                        $q->approved()
                            ->with(['user.avatar:id,path,disk'])
                            ->withCount('likes')
                            ->orderByDesc('created_at')
                            ->orderByDesc('id');
                    },
                ])
                ->withCount('likes')
                ->where('blog_id', $blogId)
                ->orderByDesc('created_at')
                ->orderByDesc('id');

            $paginator = $query->paginate($perPage);

            $allIds = $paginator->getCollection()->flatMap(function (BlogComment $c) {
                return collect([$c->id])->merge($c->replies->pluck('id'));
            })->all();

            $likedIds = [];
            if (auth()->check() && count($allIds) > 0) {
                $likedIds = array_flip(
                    BlogCommentLike::whereIn('blog_comment_id', $allIds)
                        ->where('user_id', auth()->id())
                        ->pluck('blog_comment_id')
                        ->all()
                );
            }

            $paginator->getCollection()->transform(
                fn (BlogComment $c) => $this->formatCommentForApi($c, isset($likedIds[$c->id]), $likedIds)
            );

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Comments retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog comments indexForBlog failed: ' . $e->getMessage(), ['blog_id' => $blogId]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve comments.', 500);
        }
    }

    /**
     * Public: latest approved comments across all published blogs (for homepage sidebar).
     */
    public function latestApproved(Request $request): JsonResponse
    {
        try {
            $limit = min(max((int) $request->get('limit', 5), 1), 20);

            $comments = BlogComment::approved()
                ->whereHas('blog', fn ($q) => $q->published())
                ->with(['blog:id,title,slug'])
                ->orderByDesc('created_at')
                ->limit($limit)
                ->get()
                ->map(function (BlogComment $c) {
                    return [
                        'id' => $c->id,
                        'name' => $c->name,
                        'last_name' => $c->last_name,
                        'body' => $c->body,
                        'created_at' => $c->created_at?->toIso8601String(),
                        'blog' => $c->blog ? [
                            'id' => $c->blog->id,
                            'title' => $c->blog->title,
                            'slug' => $c->blog->slug,
                        ] : null,
                    ];
                })
                ->values()
                ->all();

            return $this->successResponse($comments, 'SUCCESS', 'Latest comments retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog comments latestApproved failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve latest comments.', 500);
        }
    }

    /**
     * Admin: list all comments with filters (blog_id, status). Excludes soft-deleted by default.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $blogId = $request->get('blog_id');
            $status = $request->get('status');

            $query = BlogComment::with('blog:id,title,slug');

            if ($blogId !== null && $blogId !== '') {
                $query->where('blog_id', (int) $blogId);
            }
            if ($status && is_string($status)) {
                $status = strtolower(trim($status));
                if (in_array($status, [BlogComment::STATUS_PENDING, BlogComment::STATUS_APPROVED, BlogComment::STATUS_REJECTED], true)) {
                    $query->where('status', $status);
                }
            }

            $paginator = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);
            $paginator->getCollection()->transform(fn (BlogComment $c) => $this->formatCommentForAdminApi($c));

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Comments retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog comments index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve comments.', 500);
        }
    }

    /**
     * Admin: show single comment (including soft-deleted).
     */
    public function show(int $id): JsonResponse
    {
        try {
            $comment = BlogComment::withTrashed()->with('blog:id,title,slug')->find($id);
            if (! $comment) {
                return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
            }

            return $this->successResponse(
                $this->formatCommentForAdminApi($comment),
                'SUCCESS',
                'Comment retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Blog comment show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve comment.', 500);
        }
    }

    /**
     * Admin: set status to approved.
     */
    public function approve(int $id): JsonResponse
    {
        return $this->updateStatus($id, BlogComment::STATUS_APPROVED, 'APPROVED', 'Comment approved.', 'blog_comment.approved', 'Comment approved');
    }

    /**
     * Admin: set status to rejected.
     */
    public function reject(int $id): JsonResponse
    {
        return $this->updateStatus($id, BlogComment::STATUS_REJECTED, 'REJECTED', 'Comment rejected.', 'blog_comment.rejected', 'Comment rejected');
    }

    /**
     * Admin: update comment (name, last_name, email, body, status, created_at).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $comment = BlogComment::find($id);
            if (! $comment) {
                return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
            }

            $allowed = ['name', 'last_name', 'email', 'body', 'status', 'created_at'];
            $data = $request->only($allowed);
            if (array_key_exists('email', $data) && $data['email'] === null) {
                $data['email'] = '';
            }
            if (array_key_exists('last_name', $data) && $data['last_name'] === null) {
                $data['last_name'] = '';
            }
            $data = array_filter($data, fn ($v) => $v !== null);

            if (! empty($data)) {
                $comment->update($data);
            }

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_comment',
                'action' => 'blog_comment.updated',
                'description' => 'Comment updated',
                'subject_type' => 'blog_comment',
                'subject_id' => $comment->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(
                $this->formatCommentForAdminApi($comment->fresh(['blog:id,title,slug'])),
                'SUCCESS',
                'Comment updated successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Blog comment update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update comment.', 500);
        }
    }

    /**
     * Admin: soft delete comment.
     */
    public function destroy(int $id): JsonResponse
    {
        try {
            $comment = BlogComment::find($id);
            if (! $comment) {
                return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
            }
            $comment->delete();

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_comment',
                'action' => 'blog_comment.deleted',
                'description' => 'Comment deleted',
                'subject_type' => 'blog_comment',
                'subject_id' => (int) $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'COMMENT_DELETED', 'Comment deleted successfully.');
        } catch (\Exception $e) {
            Log::error('Blog comment destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete comment.', 500);
        }
    }

    protected function updateStatus(int $id, string $status, string $code, string $message, ?string $logAction = null, ?string $logDescription = null): JsonResponse
    {
        try {
            $comment = BlogComment::find($id);
            if (! $comment) {
                return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
            }
            $comment->update(['status' => $status]);

            if ($logAction !== null && $logDescription !== null) {
                $this->logService->log([
                    'type' => 'entity_change',
                    'category' => 'blog_comment',
                    'action' => $logAction,
                    'description' => $logDescription,
                    'subject_type' => 'blog_comment',
                    'subject_id' => $comment->id,
                    'request_method' => 'POST',
                    'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                    'ip' => request()?->ip(),
                    'user_agent' => request()?->userAgent(),
                    'status' => 'success',
                    'http_status' => 200,
                ]);
            }

            return $this->successResponse(
                $this->formatCommentForAdminApi($comment->fresh('blog:id,title,slug')),
                $code,
                $message
            );
        } catch (\Exception $e) {
            Log::error('Blog comment update status failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update comment.', 500);
        }
    }

    public static function getMaxBodyLength(): int
    {
        return self::MAX_BODY_LENGTH;
    }

    public function like(int $commentId): JsonResponse
    {
        $user = auth()->user();
        if (! $user) {
            return $this->errorResponse('UNAUTHENTICATED', 'Authentication required.', 401);
        }

        $comment = BlogComment::approved()->find($commentId);
        if (! $comment) {
            return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
        }

        BlogCommentLike::firstOrCreate([
            'blog_comment_id' => $comment->id,
            'user_id' => $user->id,
        ]);

        return $this->successResponse(
            $this->formatCommentForApi($comment->fresh(['user.avatar:id,path,disk'])->loadCount('likes')),
            'COMMENT_LIKED',
            'Comment liked.'
        );
    }

    public function unlike(int $commentId): JsonResponse
    {
        $user = auth()->user();
        if (! $user) {
            return $this->errorResponse('UNAUTHENTICATED', 'Authentication required.', 401);
        }

        $comment = BlogComment::approved()->find($commentId);
        if (! $comment) {
            return $this->errorResponse('NOT_FOUND', 'Comment not found.', 404);
        }

        BlogCommentLike::where('blog_comment_id', $comment->id)
            ->where('user_id', $user->id)
            ->delete();

        return $this->successResponse(
            $this->formatCommentForApi($comment->fresh(['user.avatar:id,path,disk'])->loadCount('likes')),
            'COMMENT_UNLIKED',
            'Comment unliked.'
        );
    }

    protected function formatCommentForApi(BlogComment $comment, ?bool $likedByCurrentUser = null, array $likedIds = []): array
    {
        $avatarUrl = null;
        if ($user = $comment->relationLoaded('user') ? $comment->user : null) {
            if ($user->relationLoaded('avatar') && $user->avatar) {
                $avatarUrl = $user->avatar->url ?? null;
            }
        }

        if ($likedByCurrentUser === null && auth()->check()) {
            $likedByCurrentUser = BlogCommentLike::where('blog_comment_id', $comment->id)
                ->where('user_id', auth()->id())
                ->exists();
        }

        $payload = [
            'id' => $comment->id,
            'parent_id' => $comment->parent_id,
            'name' => $comment->name,
            'last_name' => $comment->last_name,
            'body' => $comment->body,
            'created_at' => $comment->created_at?->toIso8601String(),
            'avatar_url' => $avatarUrl,
            'likes_count' => (int) ($comment->likes_count ?? $comment->likes()->count()),
            'liked_by_current_user' => (bool) $likedByCurrentUser,
        ];

        if ($comment->relationLoaded('replies')) {
            $payload['replies'] = $comment->replies->map(
                fn (BlogComment $reply) => $this->formatCommentForApi($reply, isset($likedIds[$reply->id]), $likedIds)
            )->values()->all();
        }

        return $payload;
    }

    protected function formatCommentForAdminApi(BlogComment $comment): array
    {
        $arr = [
            'id' => $comment->id,
            'blog_id' => $comment->blog_id,
            'blog' => $comment->relationLoaded('blog') && $comment->blog
                ? $comment->blog->only(['id', 'title', 'slug'])
                : null,
            'email' => $comment->email,
            'name' => $comment->name,
            'last_name' => $comment->last_name,
            'body' => $comment->body,
            'status' => $comment->status,
            'created_at' => $comment->created_at?->toIso8601String(),
            'updated_at' => $comment->updated_at?->toIso8601String(),
        ];
        if ($comment->trashed()) {
            $arr['deleted_at'] = $comment->deleted_at?->toIso8601String();
        }

        return $arr;
    }
}
