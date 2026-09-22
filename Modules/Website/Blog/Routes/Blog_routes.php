<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\Blog\Http\Controllers\Api\V1\BlogAuthorController;
use Modules\Website\Blog\Http\Controllers\Api\V1\BlogCategoryController;
use Modules\Website\Blog\Http\Controllers\Api\V1\BlogCommentController;
use Modules\Website\Blog\Http\Controllers\Api\V1\BlogController;
use Modules\Website\Blog\Http\Controllers\Api\V1\BlogTagController;
use Modules\Website\Blog\Http\Controllers\Api\V1\PublicBlogAuthorController;
use Modules\Website\Blog\Http\Controllers\Api\V1\PublicBlogCommentController;
use Modules\Website\Blog\Http\Controllers\Api\V1\PublicBlogController;
use Modules\Website\Blog\Http\Controllers\Api\V1\PublicFaqController;
use Modules\Website\Blog\Http\Controllers\Api\V1\FaqController;

/*
|--------------------------------------------------------------------------
| Public Blog API (normal users) – read-only, no auth
|--------------------------------------------------------------------------
|
| List and view published blogs, categories, and tags.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/blog',
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('categories', [PublicBlogController::class, 'categories']);
    Route::get('tags', [PublicBlogController::class, 'tags']);
    Route::get('comments/latest', [PublicBlogCommentController::class, 'latest']);
    Route::get('authors/{slug}/blogs', [PublicBlogAuthorController::class, 'blogs'])->where('slug', '[^/]+');
    Route::get('authors/{slug}', [PublicBlogAuthorController::class, 'showBySlug'])->where('slug', '[^/]+');
    Route::get('/', [PublicBlogController::class, 'index']);
    Route::get('slug/{slug}', [PublicBlogController::class, 'showBySlug'])->where('slug', '[^/]+');
    Route::middleware(['optional-jwt-auth'])->group(function () {
        Route::get('{blogId}/comments', [PublicBlogCommentController::class, 'index'])->where('blogId', '[0-9]+');
    });
    Route::post('comments', [PublicBlogCommentController::class, 'store']);
    Route::middleware(['auth:api', 'ensure-user-active'])->group(function () {
        Route::post('comments/{commentId}/like', [PublicBlogCommentController::class, 'like'])->where('commentId', '[0-9]+');
        Route::delete('comments/{commentId}/like', [PublicBlogCommentController::class, 'unlike'])->where('commentId', '[0-9]+');
    });
    Route::get('{blogId}/faqs', [PublicFaqController::class, 'forBlog'])->where('blogId', '[0-9]+');
    Route::get('{idOrSlug}', [PublicBlogController::class, 'show'])->where('idOrSlug', '[0-9]+|[^/]+');
});

/*
|--------------------------------------------------------------------------
| Admin Blog API (website editors) – full CRUD, auth required
|--------------------------------------------------------------------------
|
| CRUD for blogs, blog categories, and blog tags. Only website editors can access.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/website/blog',
    'middleware' => ['auth:api', 'check-user-type:website_editor'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    // Authors
    Route::get('authors', [BlogAuthorController::class, 'index']);
    Route::post('authors', [BlogAuthorController::class, 'store']);
    Route::get('authors/{id}', [BlogAuthorController::class, 'show'])->where('id', '[0-9]+');
    Route::put('authors/{id}', [BlogAuthorController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('authors/{id}', [BlogAuthorController::class, 'destroy'])->where('id', '[0-9]+');

    // Categories
    Route::get('categories', [BlogCategoryController::class, 'index']);
    Route::post('categories', [BlogCategoryController::class, 'store']);
    Route::get('categories/{id}', [BlogCategoryController::class, 'show'])->where('id', '[0-9]+');
    Route::put('categories/{id}', [BlogCategoryController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('categories/{id}', [BlogCategoryController::class, 'destroy'])->where('id', '[0-9]+');

    // Tags
    Route::get('tags', [BlogTagController::class, 'index']);
    Route::post('tags', [BlogTagController::class, 'store']);
    Route::get('tags/{id}', [BlogTagController::class, 'show'])->where('id', '[0-9]+');
    Route::put('tags/{id}', [BlogTagController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('tags/{id}', [BlogTagController::class, 'destroy'])->where('id', '[0-9]+');

    // Blogs
    Route::get('/', [BlogController::class, 'index']);
    Route::post('/', [BlogController::class, 'store']);
    Route::post('inline-image', [BlogController::class, 'uploadInlineImage']);
    Route::get('/{id}', [BlogController::class, 'show'])->where('id', '[0-9]+');
    Route::put('/{id}', [BlogController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('/{id}', [BlogController::class, 'destroy'])->where('id', '[0-9]+');
    Route::post('/{id}/photo', [BlogController::class, 'uploadPhoto'])->where('id', '[0-9]+');
    Route::delete('/{id}/photo', [BlogController::class, 'deletePhoto'])->where('id', '[0-9]+');

    // Blog comments (list, show, update, approve, reject, soft delete)
    Route::get('comments', [BlogCommentController::class, 'index']);
    Route::get('comments/{id}', [BlogCommentController::class, 'show'])->where('id', '[0-9]+');
    Route::put('comments/{id}', [BlogCommentController::class, 'update'])->where('id', '[0-9]+');
    Route::post('comments/{id}/approve', [BlogCommentController::class, 'approve'])->where('id', '[0-9]+');
    Route::post('comments/{id}/reject', [BlogCommentController::class, 'reject'])->where('id', '[0-9]+');
    Route::delete('comments/{id}', [BlogCommentController::class, 'destroy'])->where('id', '[0-9]+');

    // FAQs (generic, first use for blogs via type=blog and entity_id=blog_id)
    Route::get('faqs', [FaqController::class, 'index']);
    Route::post('faqs', [FaqController::class, 'store']);
    Route::get('faqs/{id}', [FaqController::class, 'show'])->where('id', '[0-9]+');
    Route::put('faqs/{id}', [FaqController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('faqs/{id}', [FaqController::class, 'destroy'])->where('id', '[0-9]+');
});
