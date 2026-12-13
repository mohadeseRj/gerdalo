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
    Route::get('authors/{slug}/blogs', [PublicBlogAuthorController::class, 'blogs'])->where('slug', '[^/]+');
    Route::get('authors/{slug}', [PublicBlogAuthorController::class, 'showBySlug'])->where('slug', '[^/]+');
    Route::get('/', [PublicBlogController::class, 'index']);
    Route::get('slug/{slug}', [PublicBlogController::class, 'showBySlug'])->where('slug', '[^/]+');
    Route::middleware(['optional-jwt-auth'])->group(function () {
        Route::get('{blogId}/comments', [PublicBlogCommentController::class, 'index'])->where('blogId', '[0-9]+');
        Route::post('comments', [PublicBlogCommentController::class, 'store']);
    });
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
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    // Authors
    Route::get('authors', [BlogAuthorController::class, 'index'])->middleware('permission:blog.authors.view');
    Route::post('authors', [BlogAuthorController::class, 'store'])->middleware('permission:blog.authors.create');
    Route::get('authors/{id}', [BlogAuthorController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.authors.view');
    Route::put('authors/{id}', [BlogAuthorController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.authors.update');
    Route::delete('authors/{id}', [BlogAuthorController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.authors.delete');

    // Categories
    Route::get('categories', [BlogCategoryController::class, 'index'])->middleware('permission:blog.categories.view');
    Route::post('categories', [BlogCategoryController::class, 'store'])->middleware('permission:blog.categories.create');
    Route::get('categories/{id}', [BlogCategoryController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.categories.view');
    Route::put('categories/{id}', [BlogCategoryController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.categories.update');
    Route::delete('categories/{id}', [BlogCategoryController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.categories.delete');

    // Tags
    Route::get('tags', [BlogTagController::class, 'index'])->middleware('permission:blog.tags.view');
    Route::post('tags', [BlogTagController::class, 'store'])->middleware('permission:blog.tags.create');
    Route::get('tags/{id}', [BlogTagController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.tags.view');
    Route::put('tags/{id}', [BlogTagController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.tags.update');
    Route::delete('tags/{id}', [BlogTagController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.tags.delete');

    // Blogs
    Route::get('/', [BlogController::class, 'index'])->middleware('permission:blog.posts.view');
    Route::post('/', [BlogController::class, 'store'])->middleware('permission:blog.posts.create');
    Route::post('inline-image', [BlogController::class, 'uploadInlineImage'])->middleware('permission:blog.posts.create|blog.posts.update');
    Route::get('product-options', [BlogController::class, 'productOptions'])->middleware('permission:blog.posts.update');
    Route::get('/{id}', [BlogController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.posts.view');
    Route::put('/{id}', [BlogController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.posts.update');
    Route::delete('/{id}', [BlogController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.posts.delete');
    Route::post('/{id}/photo', [BlogController::class, 'uploadPhoto'])->where('id', '[0-9]+')->middleware('permission:blog.posts.update');
    Route::delete('/{id}/photo', [BlogController::class, 'deletePhoto'])->where('id', '[0-9]+')->middleware('permission:blog.posts.update');

    // Blog comments (list, show, update, approve, reject, soft delete)
    Route::get('comments', [BlogCommentController::class, 'index'])->middleware('permission:blog.comments.view');
    Route::get('comments/{id}', [BlogCommentController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.comments.view');
    Route::put('comments/{id}', [BlogCommentController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.comments.moderate');
    Route::post('comments/{id}/approve', [BlogCommentController::class, 'approve'])->where('id', '[0-9]+')->middleware('permission:blog.comments.moderate');
    Route::post('comments/{id}/reject', [BlogCommentController::class, 'reject'])->where('id', '[0-9]+')->middleware('permission:blog.comments.moderate');
    Route::delete('comments/{id}', [BlogCommentController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.comments.delete');

    // FAQs (generic, first use for blogs via type=blog and entity_id=blog_id)
    Route::get('faqs', [FaqController::class, 'index'])->middleware('permission:blog.posts.view');
    Route::post('faqs', [FaqController::class, 'store'])->middleware('permission:blog.posts.update');
    Route::get('faqs/{id}', [FaqController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:blog.posts.view');
    Route::put('faqs/{id}', [FaqController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:blog.posts.update');
    Route::delete('faqs/{id}', [FaqController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:blog.posts.update');
});
