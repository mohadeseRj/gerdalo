<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\ContentLocale;
use Illuminate\Http\Request;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\DesignPages;

final class DesignPageController
{
    public function __construct(private readonly DesignPages $pages) {}

    public function show(Request $request, string $slug)
    {
        // "classic-mug:12,tshirt": models chosen in the address, each optionally with its color and size.
        $chosen = [];
        $products = $request->query('products');
        foreach (is_string($products) ? array_slice(explode(',', mb_substr($products, 0, 1000)), 0, 5) : [] as $part) {
            [$model, $variant] = explode(':', $part, 2) + [1 => null];
            if ($model !== '') $chosen[$model] = (int) $variant ?: null;
        }
        $text = fn (string $key) => is_string($request->query($key)) ? $request->query($key) : null;

        return response()->json($this->pages->page($slug, ContentLocale::fromRequest($request), $chosen, $text('from'), $text('category')))
            ->header('Cache-Control', 'no-store');
    }

    public function editor(Request $request, string $slug)
    {
        $model = ProductModel::publishedRaw()->where('slug', $slug)->where('studio_generated', false)->firstOrFail();

        return response()->json($this->pages->forModel($model, ContentLocale::fromRequest($request)))
            ->header('Cache-Control', 'no-store');
    }
}
