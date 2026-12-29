<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\CatalogNameSearch;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Modules\Catalog\Services\CollectionShelf;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\ProductSearch;
use Modules\Catalog\Services\PublicTaxonomy;
use Modules\Users\Services\DesignerDirectory;
use Modules\Users\Services\PublicDesignerProfile;
use Modules\Website\Blog\Models\Blog;

final class HeaderSearchController
{
    private const LIMIT = 5;

    public function __invoke(Request $request): JsonResponse
    {
        $term = $request->validate(['q' => 'required|string|min:2|max:100'])['q'];
        $locale = ContentLocale::fromRequest($request);
        $groups = [
            'product' => $this->products($locale, $term),
            'designer' => $this->designers($locale, $term),
            'collection' => $this->collections($locale, $term),
            'article' => $this->articles($locale, $term),
        ];

        // Cache by current public candidates, never by visitor or query. Publication,
        // image, translation and stock changes take effect on the next request.
        $key = 'suggestions:'.hash('sha256', serialize([$locale->locale, $groups]));
        $items = Cache::remember($key, 20, function () use ($groups, $locale) {
            $first = [];
            $remaining = [];
            foreach ($groups as $type => $rows) {
                foreach ($rows as $index => $row) {
                    $item = $this->present($type, $row, $locale);
                    if ($index === 0) $first[] = $item;
                    else $remaining[] = $item;
                }
            }
            $ranked = collect($remaining)->sortByDesc('relevance')->take(self::LIMIT - count($first));
            return collect($first)->concat($ranked)->map(fn ($item) => array_diff_key($item, ['relevance' => true]))->all();
        });

        return response()->json(['data' => $items])->header('Cache-Control', 'no-store');
    }

    private function products(ContentLocale $locale, string $term): Collection
    {
        $query = ProductOffer::query($locale, search: true)
            ->select([])
            ->selectRaw(ProductSearch::text('name').' AS name')
            ->selectRaw(ProductSearch::text('slug').' AS slug')
            ->selectRaw(ProductSearch::text('locale').' AS locale')
            ->selectRaw("COALESCE(NULLIF(products.main_image_url, ''), (SELECT images.url FROM product_images AS images
                WHERE images.product_id = products.id ORDER BY images.is_primary DESC, images.position, images.id LIMIT 1)) AS main_image_url");
        PublicDesignerProfile::translate($query, $locale, 'products.designer_id', 'artist');
        ProductSearch::apply($query, $locale, $term);
        return $this->top($query, 'products.id')->get();
    }

    private function designers(ContentLocale $locale, string $term): Collection
    {
        $query = PublicDesignerProfile::query($locale)
            ->leftJoin('media as avatars', fn ($join) => $join->on('avatars.id', 'users.avatar_id')
                ->where('avatars.is_private', false)->whereNull('avatars.deleted_at'))
            ->select('avatars.path', 'avatars.disk')
            ->selectRaw(PublicDesignerProfile::name().' AS name')
            ->selectRaw(PublicDesignerProfile::slug().' AS slug');
        return $this->matches($query, $term, PublicDesignerProfile::name(), 'users.id')->get();
    }

    private function collections(ContentLocale $locale, string $term): Collection
    {
        $query = PublicTaxonomy::query('collection', $locale)
            ->whereIn('entries.id', CollectionShelf::purchasableIds($locale))
            ->addSelect('entries.image_path');
        return $this->matches($query, $term, PublicTaxonomy::localized('name'), 'entries.id')->get();
    }

    private function articles(ContentLocale $locale, string $term): Collection
    {
        $query = Blog::publishedIn($locale->locale)->select('blogs.id', 'title as name', 'slug', 'photo_id');
        $this->matches($query->getQuery(), $term, 'blogs.title', 'blogs.id');
        return $query->with('photo')->get()->map(fn (Blog $blog) => (object) [
            'name' => $blog->name, 'slug' => $blog->slug, 'image' => $blog->getPhotoForApi()['url'] ?? null,
            'relevance' => $blog->relevance,
        ]);
    }

    private function matches(Builder $query, string $term, string $name, string $id): Builder
    {
        CatalogNameSearch::search($query, $term, $name);
        CatalogNameSearch::rank($query, $term, $name);
        return $this->top($query, $id);
    }

    private function top(Builder $query, string $id): Builder
    {
        return $query->orderByDesc('relevance')->orderByDesc($id)->limit(self::LIMIT);
    }

    private function present(string $type, object $row, ContentLocale $locale): array
    {
        $href = $type === 'collection' ? PublicTaxonomy::path('collection', $row)
            : '/'.($type === 'article' ? 'blog' : $type.'s').'/'.rawurlencode($row->slug);
        $image = match ($type) {
            'designer' => DesignerDirectory::avatarUrl($row->path, $row->disk),
            'collection' => CollectionShelf::url($row->image_path),
            'article' => $row->image,
            'product' => $row->main_image_url,
        };

        return ['type' => $type, 'title' => $row->name, 'href' => $href, 'image' => $image,
            'locale' => $row->locale ?? $locale->locale, 'relevance' => $row->relevance];
    }
}
