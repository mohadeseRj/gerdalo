<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Catalog\Services\CatalogFilters;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\PublicTaxonomy;

final class PublicTaxonomyController
{
    public function __construct(private readonly CatalogFilters $filters) {}

    public function adminCollection(Request $request, string $slug): JsonResponse
    {
        return $this->show($request, 'collection', $slug);
    }

    public function designerCollection(Request $request, string $designerSlug, string $slug): JsonResponse
    {
        return $this->show($request, 'collection', $slug, $designerSlug);
    }

    public function designerTag(Request $request, string $designerSlug, string $slug): JsonResponse
    {
        return $this->show($request, 'tag', $slug, $designerSlug);
    }

    private function show(Request $request, string $type, string $slug, ?string $designerSlug = null): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $query = PublicTaxonomy::query($type, $locale)->where('et.slug', $slug);
        if ($designerSlug === null) {
            $query->whereNull('entries.designer_id');
        } else {
            $query->where('dt.slug', $designerSlug);
        }
        if ($type === 'collection') {
            $query->addSelect('et.description', 'entries.image_path');
        }
        $entry = $query->first();
        abort_unless($entry, 404);
        $data = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']] + CatalogFilters::INPUT);
        $paths = PublicTaxonomy::localizations($type, $entry);
        $products = ProductOffer::query($locale)
            ->join("catalog_{$type}_product as membership", 'membership.product_id', 'products.id')
            ->where("membership.{$type}_id", $entry->id);
        if ($entry->designer_id !== null) {
            $products->where('products.designer_id', $entry->designer_id);
        }
        $section = $entry->designer_id === null ? 'collections' : "designer_{$type}s";
        $this->filters->apply($products, $section, $locale, $data['filters'] ?? []);
        if ($type === 'collection') {
            $products->orderBy('membership.position');
        }
        $products = $products->orderBy('products.id')->paginate(24, page: $data['page'] ?? 1)
            ->withQueryString();
        $products->setCollection(ProductOffer::presentCards($products->getCollection(), $locale));
        $data = [
            'name' => $entry->name,
            'designer_name' => $entry->designer_name,
            'slug' => $entry->slug,
            'path' => PublicTaxonomy::path($type, $entry),
            'locale' => $locale->locale,
            'available_locales' => array_keys($paths),
            'localized_paths' => $paths,
            'is_indexable' => (bool) $entry->is_indexable,
            'products' => $products,
        ];
        if ($type === 'collection') {
            $data += [
                'image_url' => $entry->image_path ? Storage::disk(config('catalog.images.disk'))->url($entry->image_path) : null,
                'description' => CatalogHtmlSanitizer::forDisplay($entry->description),
            ];
        }

        return response()->json($data)->header('Cache-Control', 'no-store');
    }

    public function sitemap(Request $request): JsonResponse
    {
        $page = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        $locale = ContentLocale::fromRequest($request);
        $entries = PublicTaxonomy::query('collection', $locale)->whereNull('entries.designer_id')->orderBy('entries.id')
            ->paginate(100, page: $page['page'] ?? 1)->through(fn (object $entry) => [
                'path' => PublicTaxonomy::path('collection', $entry),
                'updated_at' => $entry->updated_at,
                'is_indexable' => (bool) $entry->is_indexable,
            ]);

        return response()->json($entries)->header('Cache-Control', 'no-store');
    }
}
