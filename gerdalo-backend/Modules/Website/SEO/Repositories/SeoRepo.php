<?php

namespace Modules\Website\SEO\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Models\SeoOverride;
use Modules\Website\SEO\Models\SeoPattern;
use Modules\Website\SEO\Models\SeoRedirect;
use Modules\Website\SEO\Models\SeoSetting;
use Modules\Website\SEO\Models\SeoStaticPage;
use Modules\Website\SEO\Services\SeoService;

class SeoRepo
{
    use ApiResponse;

    /**
     * List all static pages (for admin).
     */
    public function indexStaticPages(): JsonResponse
    {
        $pages = SeoStaticPage::orderBy('slug')->get();

        return $this->successResponse(
            ['pages' => $pages->toArray()],
            'SUCCESS',
            'Static pages retrieved successfully.'
        );
    }

    /**
     * Get one static page by slug.
     */
    public function showStaticPage(string $slug): JsonResponse
    {
        $page = SeoStaticPage::where('slug', $slug)->first();
        if (! $page) {
            return $this->errorResponse('NOT_FOUND', 'Static page not found.', 404);
        }

        return $this->successResponse($page->toArray(), 'SUCCESS', 'Static page retrieved successfully.');
    }

    /**
     * Update static page SEO.
     */
    public function updateStaticPage(Request $request, string $slug): JsonResponse
    {
        $page = SeoStaticPage::where('slug', $slug)->first();
        if (! $page) {
            return $this->errorResponse('NOT_FOUND', 'Static page not found.', 404);
        }
        $page->fill($request->only([
            'seo_title', 'seo_description', 'is_indexable', 'canonical_url', 'include_sitename',
        ]));
        $page->save();

        return $this->successResponse($page->fresh()->toArray(), 'SUCCESS', 'Static page updated successfully.');
    }

    /**
     * List all patterns (blog_category, blog_post).
     */
    public function indexPatterns(): JsonResponse
    {
        $patterns = SeoPattern::orderBy('type')->get();

        return $this->successResponse(
            ['patterns' => $patterns->toArray()],
            'SUCCESS',
            'Patterns retrieved successfully.'
        );
    }

    /**
     * Normalize pattern type: accept blog_category or blog-category (and blog_post / blog-post).
     */
    private function normalizePatternType(string $type): string
    {
        return trim(str_replace('-', '_', $type), " \t\n\r/");
    }

    /**
     * Get one pattern by type.
     */
    public function showPattern(string $type): JsonResponse
    {
        $type = $this->normalizePatternType($type);
        $err = $this->validatePatternType($type);
        if ($err) {
            return $err;
        }
        $pattern = SeoPattern::where('type', $type)->first();
        if (! $pattern) {
            return $this->errorResponse('NOT_FOUND', 'Pattern not found.', 404);
        }

        return $this->successResponse($pattern->toArray(), 'SUCCESS', 'Pattern retrieved successfully.');
    }

    /**
     * Update or create pattern by type.
     */
    public function updatePattern(Request $request, string $type): JsonResponse
    {
        $type = $this->normalizePatternType($type);
        $err = $this->validatePatternType($type);
        if ($err) {
            return $err;
        }
        $pattern = SeoPattern::firstOrNew(['type' => $type]);
        $pattern->fill($request->only([
            'seo_title_pattern', 'seo_description_pattern', 'is_indexable',
            'canonical_url_pattern', 'include_sitename',
        ]));
        $pattern->save();

        return $this->successResponse($pattern->fresh()->toArray(), 'SUCCESS', 'Pattern saved successfully.');
    }

    /**
     * Get override for a blog category or blog post. Returns null payload if no override (follows pattern).
     */
    public function showOverride(string $entityType, int $entityId): JsonResponse
    {
        $err = $this->validateEntityType($entityType);
        if ($err) {
            return $err;
        }
        $override = SeoOverride::where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->first();
        if (! $override) {
            return $this->successResponse(
                ['override' => null, 'follows_pattern' => true],
                'SUCCESS',
                'No override; entity follows pattern.'
            );
        }

        return $this->successResponse(
            ['override' => $override->toArray(), 'follows_pattern' => false],
            'SUCCESS',
            'Override retrieved successfully.'
        );
    }

    /**
     * Set or update override for a blog category or blog post.
     */
    public function saveOverride(Request $request, string $entityType, int $entityId): JsonResponse
    {
        $err = $this->validateEntityType($entityType);
        if ($err) {
            return $err;
        }
        $override = SeoOverride::firstOrNew([
            'entity_type' => $entityType,
            'entity_id' => $entityId,
        ]);
        $override->fill($request->validated());
        $override->save();

        return $this->successResponse(
            ['override' => $override->fresh()->toArray(), 'follows_pattern' => false],
            'SUCCESS',
            'Override saved successfully.'
        );
    }

    /**
     * Delete override so entity follows pattern again.
     */
    public function deleteOverride(string $entityType, int $entityId): JsonResponse
    {
        $err = $this->validateEntityType($entityType);
        if ($err) {
            return $err;
        }
        $deleted = SeoOverride::where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->delete();
        if (! $deleted) {
            return $this->successResponse(null, 'SUCCESS', 'No override existed; entity already follows pattern.');
        }

        return $this->successResponse(null, 'SUCCESS', 'Override deleted; entity now follows pattern.');
    }

    /**
     * Get global SEO settings.
     */
    public function showSettings(): JsonResponse
    {
        $settings = SeoSetting::with('favicon')->first();
        if (! $settings) {
            return $this->successResponse([
                'sitename' => '',
                'sitename_separator' => '|',
                'sitename_position' => 'end',
                'site_description' => '',
                'default_indexable' => true,
                'robots_txt' => app(SeoService::class)->defaultRobotsTxt(),
                'favicon' => null,
                'theme_colors' => null,
                'text_direction' => 'ltr',
            ], 'SUCCESS', 'Settings retrieved (defaults).');
        }

        return $this->successResponse([
            'id' => $settings->id,
            'sitename' => $settings->sitename ?? '',
            'sitename_separator' => $settings->sitename_separator ?? '|',
            'sitename_position' => $settings->sitename_position ?? 'end',
            'site_description' => $settings->site_description ?? '',
            'default_indexable' => (bool) ($settings->default_indexable ?? true),
            'robots_txt' => $settings->robots_txt ?? app(SeoService::class)->defaultRobotsTxt(),
            'favicon' => $settings->getFaviconForApi(),
            'theme_colors' => $settings->theme_colors,
            'text_direction' => $settings->text_direction ?? 'ltr',
        ], 'SUCCESS', 'Settings retrieved successfully.');
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $settings = SeoSetting::first();
        if (! $settings) {
            $settings = new SeoSetting;
        }
        $settings->fill($request->only([
            'sitename',
            'sitename_separator',
            'sitename_position',
            'site_description',
            'default_indexable',
            'robots_txt',
            'theme_colors',
            'text_direction',
        ]));
        $settings->save();
        $settings->load('favicon');

        return $this->successResponse([
            'id' => $settings->id,
            'sitename' => $settings->sitename ?? '',
            'sitename_separator' => $settings->sitename_separator ?? '|',
            'sitename_position' => $settings->sitename_position ?? 'end',
            'site_description' => $settings->site_description ?? '',
            'default_indexable' => (bool) ($settings->default_indexable ?? true),
            'robots_txt' => $settings->robots_txt ?? app(SeoService::class)->defaultRobotsTxt(),
            'favicon' => $settings->getFaviconForApi(),
            'theme_colors' => $settings->theme_colors,
            'text_direction' => $settings->text_direction ?? 'ltr',
        ], 'SUCCESS', 'Settings updated successfully.');
    }

    public function uploadFavicon(Request $request): JsonResponse
    {
        try {
            $settings = SeoSetting::first();
            if (! $settings) {
                $settings = SeoSetting::create([
                    'sitename' => '',
                    'sitename_separator' => '|',
                    'sitename_position' => SeoSetting::SITENAME_POSITION_END,
                    'default_indexable' => true,
                ]);
            }
            if (! $request->hasFile('favicon') || ! $request->file('favicon')->isValid()) {
                return $this->errorResponse('INVALID_FILE_UPLOAD', 'Invalid favicon file.', 400);
            }
            $err = $this->uploadFaviconFile($request->file('favicon'), $settings);
            if ($err !== null) {
                return $err;
            }
            $settings->load('favicon');

            return $this->successResponse(
                ['favicon' => $settings->getFaviconForApi()],
                'FAVICON_UPLOADED',
                'Favicon uploaded successfully.',
                201
            );
        } catch (\Exception $e) {
            return $this->errorResponse('UPLOAD_FAILED', 'Failed to upload favicon.', 500);
        }
    }

    public function deleteFavicon(): JsonResponse
    {
        try {
            $settings = SeoSetting::first();
            if (! $settings || ! $settings->favicon_id) {
                return $this->successResponse(['favicon' => null], 'NO_FAVICON', 'No favicon to delete.');
            }
            $media = \Modules\Media\Models\Media::find($settings->favicon_id);
            if ($media) {
                $media->delete();
            }
            $settings->update(['favicon_id' => null]);

            return $this->successResponse(['favicon' => null], 'FAVICON_DELETED', 'Favicon deleted successfully.');
        } catch (\Exception $e) {
            return $this->errorResponse('DELETE_FAILED', 'Failed to delete favicon.', 500);
        }
    }

    protected function uploadFaviconFile($file, SeoSetting $settings): ?JsonResponse
    {
        $imageService = app(\Modules\Media\Services\ImageProcessingService::class);
        if (! $imageService->validateImage($file, 2 * 1024 * 1024)) {
            return $this->errorResponse('INVALID_IMAGE_OR_FILE_TOO_LARGE', 'Favicon must be JPEG, PNG, GIF, WebP, or ICO. Maximum size is 2MB.', 400);
        }

        $processedData = null;
        try {
            if ($settings->favicon_id) {
                $old = \Modules\Media\Models\Media::find($settings->favicon_id);
                if ($old) {
                    $old->delete();
                }
            }

            $processedData = $imageService->processImage($file, 512, 512);
            $media = \Modules\Media\Models\Media::create([
                'user_id' => auth()->id(),
                'filename' => $processedData['filename'],
                'original_filename' => $file->getClientOriginalName(),
                'mime_type' => $processedData['mime_type'],
                'size' => $processedData['size'],
                'disk' => 'public',
                'path' => $processedData['path'],
                'type' => \Modules\Media\Models\Media::TYPE_IMAGE,
                'width' => $processedData['width'],
                'height' => $processedData['height'],
                'is_private' => false,
                'metadata' => $processedData['metadata'],
                'alt_text' => 'Site favicon',
                'description' => 'Website favicon',
            ]);
            $settings->update(['favicon_id' => $media->id]);

            return null;
        } catch (\Exception $e) {
            if ($processedData && ! empty($processedData['path'])) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($processedData['path']);
            }
            throw $e;
        }
    }

    /**
     * List redirects.
     */
    public function indexRedirects(): JsonResponse
    {
        $redirects = SeoRedirect::orderBy('id')->get();

        return $this->successResponse(
            ['redirects' => $redirects->toArray()],
            'SUCCESS',
            'Redirects retrieved successfully.'
        );
    }

    /**
     * Create redirect.
     */
    public function storeRedirect(Request $request): JsonResponse
    {
        $redirect = SeoRedirect::create(array_merge(
            ['code' => 301],
            $request->only(['old_url', 'new_url', 'code'])
        ));

        return $this->successResponse($redirect->toArray(), 'SUCCESS', 'Redirect created successfully.', 201);
    }

    /**
     * Get one redirect.
     */
    public function showRedirect(int $id): JsonResponse
    {
        $redirect = SeoRedirect::find($id);
        if (! $redirect) {
            return $this->errorResponse('NOT_FOUND', 'Redirect not found.', 404);
        }

        return $this->successResponse($redirect->toArray(), 'SUCCESS', 'Redirect retrieved successfully.');
    }

    /**
     * Update redirect.
     */
    public function updateRedirect(Request $request, int $id): JsonResponse
    {
        $redirect = SeoRedirect::find($id);
        if (! $redirect) {
            return $this->errorResponse('NOT_FOUND', 'Redirect not found.', 404);
        }
        $redirect->fill($request->only(['old_url', 'new_url', 'code']));
        $redirect->is_active = true;
        $redirect->save();

        return $this->successResponse($redirect->fresh()->toArray(), 'SUCCESS', 'Redirect updated successfully.');
    }

    /**
     * Delete redirect.
     */
    public function destroyRedirect(int $id): JsonResponse
    {
        $redirect = SeoRedirect::find($id);
        if (! $redirect) {
            return $this->errorResponse('NOT_FOUND', 'Redirect not found.', 404);
        }
        $redirect->delete();

        return $this->successResponse(null, 'SUCCESS', 'Redirect deleted successfully.');
    }

    /** @return JsonResponse|null */
    private function validatePatternType(string $type): ?JsonResponse
    {
        $allowed = [SeoPattern::TYPE_BLOG_CATEGORY, SeoPattern::TYPE_BLOG_POST];
        if (! in_array($type, $allowed, true)) {
            return $this->errorResponse('INVALID_TYPE', 'Invalid pattern type. Use: blog_category, blog_post', 400);
        }

        return null;
    }

    /** @return JsonResponse|null */
    private function validateEntityType(string $entityType): ?JsonResponse
    {
        $allowed = [SeoOverride::ENTITY_BLOG_CATEGORY, SeoOverride::ENTITY_BLOG_POST];
        if (! in_array($entityType, $allowed, true)) {
            return $this->errorResponse('INVALID_TYPE', 'Invalid entity type. Use: blog_category, blog_post', 400);
        }

        return null;
    }
}
