<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Modules\Website\SEO\Services\SeoService;
use Modules\Website\SEO\Models\SeoRedirect;

/**
 * Public API: get SEO data for a page. No authentication required.
 * Static pages: ?page=homepage|about|contact|blog-parent|products
 * Dynamic: ?page=blog-category&slug=... or &id=... ; ?page=blog-post&slug=... or &id=...
 */
class PublicSeoController extends BaseApiController
{
    use ApiResponse;

    public function __construct(
        protected SeoService $seoService
    ) {}

    /**
     * Get SEO for any page. Query: page (required), slug or id (for dynamic pages).
     */
    public function show(Request $request): JsonResponse
    {
        $page = $request->query('page');
        if (! is_string($page) || $page === '') {
            return $this->errorResponse('INVALID_PAGE', 'Missing or invalid page key.', 400);
        }

        $page = strtolower(trim($page));

        // Dynamic: blog-category, blog-post
        if ($page === 'blog-category') {
            $slug = $request->query('slug');
            $id = $request->query('id');
            if ($slug !== null && $slug !== '') {
                $data = $this->seoService->getBlogCategorySeo((string) $slug);
            } elseif ($id !== null && $id !== '') {
                $data = $this->seoService->getBlogCategorySeo(is_numeric($id) ? (int) $id : (string) $id);
            } else {
                return $this->errorResponse('MISSING_IDENTIFIER', 'For blog-category provide slug or id.', 400);
            }
            if (! $data) {
                return $this->errorResponse('NOT_FOUND', 'Blog category not found.', 404);
            }

            return $this->successResponse($data, 'SUCCESS', 'SEO retrieved successfully.');
        }

        if ($page === 'blog-post') {
            $slug = $request->query('slug');
            $id = $request->query('id');
            if ($slug !== null && $slug !== '') {
                $data = $this->seoService->getBlogPostSeo((string) $slug, $request->route('lang'));
            } elseif ($id !== null && $id !== '') {
                $data = $this->seoService->getBlogPostSeo(is_numeric($id) ? (int) $id : (string) $id, $request->route('lang'));
            } else {
                return $this->errorResponse('MISSING_IDENTIFIER', 'For blog-post provide slug or id.', 400);
            }
            if (! $data) {
                return $this->errorResponse('NOT_FOUND', 'Blog post not found.', 404);
            }

            return $this->successResponse($data, 'SUCCESS', 'SEO retrieved successfully.');
        }

        // Static page
        $data = $this->seoService->getStaticPageSeo($page, (string) $request->route('lang'));
        if (! $data) {
            return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
        }

        return $this->successResponse($data, 'SUCCESS', 'SEO retrieved successfully.');
    }

    /**
     * Get global SEO settings only (sitename, separator, position).
     */
    public function settings(): JsonResponse
    {
        $data = $this->seoService->getSettings();

        return $this->successResponse($data, 'SUCCESS', 'SEO settings retrieved successfully.');
    }

    public function robotsTxt(): \Illuminate\Http\Response
    {
        $settings = $this->seoService->getSettings();
        $content = trim((string) ($settings['robots_txt'] ?? ''));
        if ($content === '') {
            $content = $this->seoService->defaultRobotsTxt();
        }

        $content = $this->seoService->stripPrivatePathsFromRobotsTxt($content);

        return response($content, 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    /**
     * List all redirects. Frontend uses this to handle redirects (old_url -> new_url, code).
     */
    public function redirects(): JsonResponse
    {
        $items = Cache::remember('seo:public:redirects', 60, static fn () =>
            SeoRedirect::where('is_active', true)->orderBy('id')->get(['id', 'old_url', 'new_url', 'code'])->toArray());

        return $this->successResponse(
            ['redirects' => $items],
            'SUCCESS',
            'Redirects retrieved successfully.'
        );
    }
}
