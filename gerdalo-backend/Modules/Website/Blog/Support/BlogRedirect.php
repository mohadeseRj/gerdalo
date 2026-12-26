<?php

namespace Modules\Website\Blog\Support;

use Illuminate\Validation\ValidationException;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\SEO\Models\SeoRedirect;

final class BlogRedirect
{
    public static function path(Blog $blog): string
    {
        return ($blog->locale === 'fa' ? '' : '/'.$blog->locale).'/blog/'.$blog->slug;
    }

    public static function write(string $source, string $destination, int $code, string $field): void
    {
        if (!preg_match('~\A/(?!/)[^\x00-\x20\x7f\\\\]*\z~u', $destination)) {
            throw ValidationException::withMessages([$field => ['Enter an internal website path.']]);
        }

        $rules = [];
        $sourceIds = [];
        foreach (SeoRedirect::orderBy('id')->lockForUpdate()->get() as $rule) {
            $path = self::normalize($rule->old_url);
            if ($rule->is_active) {
                $rules[$path] ??= $rule->new_url;
            }
            if ($path === $source) {
                $sourceIds[] = $rule->id;
            }
        }

        $seen = [$source => true];
        $target = self::normalize($destination);
        while (true) {
            if (isset($seen[$target])) {
                throw ValidationException::withMessages([$field => ['This redirect would create a loop.']]);
            }
            if (!isset($rules[$target])) {
                break;
            }
            $seen[$target] = true;
            $target = self::normalize($rules[$target]);
        }

        if ($sourceIds === []) {
            SeoRedirect::create(['old_url' => $source, 'new_url' => $destination, 'code' => $code]);
        } else {
            SeoRedirect::whereIn('id', $sourceIds)->update(['new_url' => $destination, 'code' => $code, 'is_active' => true]);
        }
    }

    private static function normalize(string $url): string
    {
        $path = parse_url(trim($url), PHP_URL_PATH) ?: '/';
        $path = rawurldecode(rawurldecode($path));
        $segments = [];
        foreach (explode('/', $path) as $segment) {
            if ($segment === '..') {
                array_pop($segments);
            } elseif ($segment !== '' && $segment !== '.') {
                $segments[] = $segment;
            }
        }

        return '/'.implode('/', $segments);
    }
}
