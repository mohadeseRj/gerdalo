<?php

namespace Modules\Website\Blog\Support;

class BlogLinkCounter
{
    /**
     * @return array{internal: int, external: int}
     */
    public static function countFromHtml(?string $html, ?string $appUrl = null): array
    {
        $internal = 0;
        $external = 0;

        if (! is_string($html) || trim($html) === '') {
            return ['internal' => 0, 'external' => 0];
        }

        $appHost = self::normalizeHost($appUrl ?? (string) config('app.url'));

        if (! preg_match_all('/<a\b[^>]*\bhref\s*=\s*(["\'])(.*?)\1/is', $html, $matches)) {
            return ['internal' => 0, 'external' => 0];
        }

        foreach ($matches[2] as $href) {
            $href = trim(html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            if ($href === '' || $href === '#') {
                continue;
            }

            if (preg_match('/^(mailto|tel|javascript):/i', $href)) {
                continue;
            }

            if (str_starts_with($href, '/') && ! str_starts_with($href, '//')) {
                $internal++;
                continue;
            }

            if (preg_match('/^https?:\/\//i', $href) || str_starts_with($href, '//')) {
                $url = str_starts_with($href, '//') ? 'https:'.$href : $href;
                $host = self::normalizeHost($url);
                if ($appHost && $host && strcasecmp($host, $appHost) === 0) {
                    $internal++;
                } else {
                    $external++;
                }
                continue;
            }

            if (! preg_match('/^[a-z][a-z0-9+.-]*:/i', $href)) {
                $internal++;
            }
        }

        return ['internal' => $internal, 'external' => $external];
    }

    private static function normalizeHost(?string $url): ?string
    {
        if (! is_string($url) || $url === '') {
            return null;
        }

        $host = parse_url($url, PHP_URL_HOST);

        return is_string($host) && $host !== '' ? strtolower($host) : null;
    }
}
