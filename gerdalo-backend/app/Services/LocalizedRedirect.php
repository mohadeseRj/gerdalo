<?php

namespace App\Services;

use App\Models\ContentTranslation;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Website\Blog\Support\BlogRedirect;
use Modules\Website\SEO\Models\SeoRedirect;

final class LocalizedRedirect
{
    public static function changed(ContentTranslation $row): void
    {
        $old = $row->getRawOriginal('slug');
        if (!$row->wasChanged('slug') || !$old || !$row->slug) {
            return;
        }

        $prefix = $row->locale === 'fa' ? '' : '/'.$row->locale;
        $path = match ($row->entity_type) {
            'product' => '/products/',
            'category' => '/products/category/',
            'designer' => '/designers/',
            'collection', 'tag' => self::taxonomyPrefix($row),
            default => null,
        };
        if ($path !== null) {
            self::move($prefix.$path.$old, $prefix.$path.$row->slug);
        }
        if ($row->entity_type === 'designer') {
            foreach (['collection', 'tag'] as $type) {
                $slugs = ContentTranslation::where('locale', $row->locale)
                    ->where('entity_type', $type)->where('slug_scope', $row->designer_id)
                    ->whereNotNull('slug')->pluck('slug');
                foreach ($slugs as $slug) {
                    $suffix = "/{$type}s/$slug";
                    self::move($prefix.$path.$old.$suffix, $prefix.$path.$row->slug.$suffix);
                }
            }
        }
    }

    public static function move(string $source, string $destination): void
    {
        $path = $destination;
        $seen = [];
        while (!isset($seen[$path])) {
            $seen[$path] = true;
            $rule = SeoRedirect::where('old_url', $path)->where('code', 308)->where('is_active', true)
                ->lockForUpdate()->first();
            if (!$rule) {
                break;
            }
            if ($rule->new_url === $source) {
                SeoRedirect::where('old_url', $destination)->where('code', 308)->update(['is_active' => false]);
                break;
            }
            $path = $rule->new_url;
        }
        BlogRedirect::write($source, $destination, 308, 'slug');
    }

    private static function taxonomyPrefix(ContentTranslation $row): ?string
    {
        $type = $row->entity_type;
        $owner = CatalogTaxonomy::forType($type)->find($row->{$type.'_id'})?->designer_id;
        if (!$owner) {
            return "/{$type}s/";
        }
        $slug = ContentTranslation::where('locale', $row->locale)->where('designer_id', $owner)->value('slug');

        return $slug ? "/designers/$slug/{$type}s/" : null;
    }
}
