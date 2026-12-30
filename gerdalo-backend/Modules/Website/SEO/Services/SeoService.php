<?php

namespace Modules\Website\SEO\Services;

use Modules\Website\SEO\Databases\Seeders\SeoStaticPagesSeeder;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Modules\Website\SEO\Models\SeoOverride;
use Modules\Website\SEO\Models\SeoPattern;
use Modules\Website\SEO\Models\SeoSetting;
use Illuminate\Support\Facades\Cache;
use Modules\Website\SEO\Models\SeoStaticPage;

class SeoService
{
    /** The home page in its own language while nobody has written its SEO texts (F-016). */
    private const HOME_TEXTS = [
        'fa' => ['seo_title' => 'زندگیت رو همون‌طور که دوست داری دیزاین کن',
            'seo_description' => 'از اولین قهوه‌ی صبح تا چیزهایی که هر روز همراهتن؛ بذار یه تکه از دنیای تو باشن.'],
        'en' => ['seo_title' => 'Create and sell custom products',
            'seo_description' => 'From the first morning coffee to the things you carry every day — let them be a piece of your world.'],
    ];

    /**
     * Get resolved SEO for a static page by slug.
     * Returns raw SEO data + global settings so frontend can build full title with sitename.
     */
    public function getStaticPageSeo(string $slug, string $locale): ?array
    {
        $page = SeoStaticPage::where('slug', $slug)->first();
        if (! $page) {
            return null;
        }

        if ($slug === 'homepage') {
            foreach (self::HOME_TEXTS[$locale] ?? self::HOME_TEXTS['en'] as $field => $text) {
                if (in_array($page->$field, [null, '', SeoStaticPagesSeeder::$defaults[$slug][$field]], true)) $page->$field = $text;
            }
        }

        $settings = $this->getSettings();
        $title = $this->applySitenameToTitle(
            $page->seo_title ?? '',
            $page->include_sitename,
            $settings
        );

        return [
            'page_key' => $slug,
            'seo_title' => $title,
            'seo_title_raw' => $page->seo_title,
            'seo_description' => $page->seo_description,
            'is_indexable' => $page->is_indexable,
            'canonical_url' => $page->canonical_url,
            'include_sitename' => $page->include_sitename,
            'settings' => $settings,
        ];
    }

    /**
     * Get resolved SEO for a blog category by id or slug.
     * Uses pattern with {title} replaced by category name; override wins if present.
     */
    public function getBlogCategorySeo(int|string $idOrSlug): ?array
    {
        $category = is_numeric($idOrSlug)
            ? BlogCategory::find($idOrSlug)
            : BlogCategory::where('slug', $idOrSlug)->first();

        if (! $category) {
            return null;
        }

        $override = SeoOverride::where('entity_type', SeoOverride::ENTITY_BLOG_CATEGORY)
            ->where('entity_id', $category->id)
            ->first();

        if ($override) {
            return $this->formatResolvedSeo(
                $override->seo_title,
                $override->seo_description,
                $override->is_indexable,
                $override->canonical_url,
                $override->include_sitename,
                'blog_category',
                $category->id,
                $category->slug,
                null
            );
        }

        $pattern = SeoPattern::where('type', SeoPattern::TYPE_BLOG_CATEGORY)->first();
        if (! $pattern) {
            return $this->formatResolvedSeo(
                $category->name,
                $category->description,
                true,
                null,
                true,
                'blog_category',
                $category->id,
                $category->slug,
                null
            );
        }

        $title = str_replace('{title}', $category->name, $pattern->seo_title_pattern ?? '');
        $description = str_replace('{title}', $category->name, $pattern->seo_description_pattern ?? '');
        $canonical = $pattern->canonical_url_pattern
            ? str_replace('{title}', $category->slug, $pattern->canonical_url_pattern)
            : null;

        return $this->formatResolvedSeo(
            $title,
            $description,
            $pattern->is_indexable,
            $canonical,
            $pattern->include_sitename,
            'blog_category',
            $category->id,
            $category->slug,
            $settings = $this->getSettings()
        );
    }

    /**
     * Get resolved SEO for a blog post by id or slug.
     * Uses pattern with {title} replaced by blog title; override wins if present.
     */
    public function getBlogPostSeo(int|string $idOrSlug, string $locale): ?array
    {
        $blog = is_numeric($idOrSlug)
            ? Blog::publishedIn($locale)->find($idOrSlug)
            : Blog::publishedIn($locale)->where('slug', $idOrSlug)->first();

        if (! $blog) {
            return null;
        }

        $override = SeoOverride::where('entity_type', SeoOverride::ENTITY_BLOG_POST)
            ->where('entity_id', $blog->id)
            ->first();

        if ($override) {
            return $this->formatResolvedSeo(
                $override->seo_title ?: $blog->title,
                $override->seo_description ?: $blog->summary,
                $override->is_indexable,
                $override->canonical_url,
                $override->include_sitename,
                'blog_post',
                $blog->id,
                $blog->slug,
                null
            ) + $this->blogOpenGraph($blog, $override);
        }

        $pattern = SeoPattern::where('type', SeoPattern::TYPE_BLOG_POST)->first();
        if (! $pattern) {
            return $this->formatResolvedSeo(
                $blog->title,
                $blog->summary,
                true,
                null,
                true,
                'blog_post',
                $blog->id,
                $blog->slug,
                null
            ) + $this->blogOpenGraph($blog);
        }

        $title = str_replace('{title}', $blog->title, $pattern->seo_title_pattern ?: $blog->title);
        $description = str_replace('{title}', $blog->title, $pattern->seo_description_pattern ?? $blog->summary ?? '');
        $canonical = $pattern->canonical_url_pattern
            ? str_replace('{title}', $blog->slug, $pattern->canonical_url_pattern)
            : null;

        return $this->formatResolvedSeo(
            $title,
            $description,
            $pattern->is_indexable,
            $canonical,
            $pattern->include_sitename,
            'blog_post',
            $blog->id,
            $blog->slug,
            $this->getSettings()
        ) + $this->blogOpenGraph($blog);
    }

    private function blogOpenGraph(Blog $blog, ?SeoOverride $override = null): array
    {
        return [
            'og_title' => $override?->og_title,
            'og_description' => $override?->og_description,
            'og_image' => $override?->og_image ?: $blog->getPhotoForApi()['url'] ?? null,
            'og_url' => $override?->og_url,
            'og_type' => $override?->og_type ?: 'article',
        ];
    }

    /**
     * Get global SEO settings (sitename, separator, position).
     */
    public function getSettings(): array
    {
        return Cache::remember('seo:public:settings', 60, function () {
            $row = SeoSetting::with('favicon')->first();
            return $row ? $this->formatSettingsPayload($row) : $this->defaultSettingsPayload();
        });
    }

    private function defaultSettingsPayload(): array
    {
        return [
            'sitename' => '',
            'sitename_separator' => '|',
            'sitename_position' => SeoSetting::SITENAME_POSITION_END,
            'site_description' => '',
            'default_indexable' => true,
            'robots_txt' => $this->defaultRobotsTxt(),
            'favicon' => null,
            'theme_colors' => null,
            'text_direction' => 'ltr',
        ];
    }

    private function formatSettingsPayload(SeoSetting $row): array
    {
        return [
            'sitename' => $row->sitename ?? '',
            'sitename_separator' => $row->sitename_separator ?? '|',
            'sitename_position' => $row->sitename_position ?? SeoSetting::SITENAME_POSITION_END,
            'site_description' => $row->site_description ?? '',
            'default_indexable' => (bool) ($row->default_indexable ?? true),
            'robots_txt' => $row->robots_txt ?? $this->defaultRobotsTxt(),
            'favicon' => $row->getFaviconForApi(),
            'theme_colors' => $row->theme_colors,
            'text_direction' => $row->text_direction ?? 'ltr',
        ];
    }

    public function defaultRobotsTxt(): string
    {
        $frontend = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', '')), '/');

        return "User-agent: *\nAllow: /\n" . ($frontend ? "Sitemap: {$frontend}/sitemap.xml\n" : '');
    }

    /**
     * Remove Allow/Disallow lines that name private auth or panel paths (listing them leaks the routes).
     */
    public function stripPrivatePathsFromRobotsTxt(string $robotsTxt): string
    {
        $markers = [
            'authentication',
            'sign-in',
            'sign-up',
            'forgot-password',
            'reset-password',
            'confirm-email',
            'grdl-pnl',
            '/admin',
            '/secure',
        ];

        $lines = preg_split("/\r\n|\n|\r/", $robotsTxt) ?: [];
        $kept = [];
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '') {
                $kept[] = $line;
                continue;
            }
            if (! preg_match('/^(disallow|allow|noindex)\s*:/i', $trimmed)) {
                $kept[] = $line;
                continue;
            }
            $lower = strtolower($trimmed);
            $leaks = false;
            foreach ($markers as $marker) {
                if (str_contains($lower, strtolower($marker))) {
                    $leaks = true;
                    break;
                }
            }
            if (! $leaks) {
                $kept[] = $line;
            }
        }

        $out = implode("\n", $kept);
        $out = preg_replace("/\n{3,}/", "\n\n", $out) ?? $out;

        return rtrim($out) . "\n";
    }

    /**
     * Build final title with sitename (beginning/end) for frontend display.
     */
    public function applySitenameToTitle(string $title, bool $includeSitename, array $settings): string
    {
        if (! $includeSitename || empty($settings['sitename'])) {
            return $title;
        }
        $sep = $settings['sitename_separator'] ?? '|';
        $pos = $settings['sitename_position'] ?? SeoSetting::SITENAME_POSITION_END;
        $site = trim($settings['sitename']);
        if ($pos === SeoSetting::SITENAME_POSITION_BEGINNING) {
            return trim($site . ' ' . $sep . ' ' . $title);
        }
        if ($pos === SeoSetting::SITENAME_POSITION_END) {
            return trim($title . ' ' . $sep . ' ' . $site);
        }

        return $title;
    }

    private function formatResolvedSeo(
        string $seoTitle,
        ?string $seoDescription,
        bool $isIndexable,
        ?string $canonicalUrl,
        bool $includeSitename,
        string $pageType,
        int $entityId,
        string $entitySlug,
        ?array $settings
    ): array {
        $settings = $settings ?? $this->getSettings();
        $finalTitle = $this->applySitenameToTitle($seoTitle, $includeSitename, $settings);

        return [
            'page_key' => $pageType,
            'entity_id' => $entityId,
            'entity_slug' => $entitySlug,
            'seo_title' => $finalTitle,
            'seo_title_raw' => $seoTitle,
            'seo_description' => $seoDescription,
            'is_indexable' => $isIndexable,
            'canonical_url' => $canonicalUrl,
            'include_sitename' => $includeSitename,
            'settings' => $settings,
        ];
    }
}
