<?php

namespace Modules\Users\Services;

use App\Services\CatalogNameSearch;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\ProductOffer;
use Modules\Media\Models\Media;
use Modules\Users\Http\Resources\Api\V1\PublicDesignerCardResource;

final class DesignerDirectory
{
    public const SORTS = ['newest', 'popular', 'alphabetical'];

    private const GENERATION = 'designer-directory:generation';

    public static function invalidate(): void
    {
        DB::afterCommit(fn () => Cache::forever(self::GENERATION, (string) Str::uuid()));
    }

    /** @param list<string> $specialties */
    public function page(Request $request, ContentLocale $locale, int $page, string $search, string $sort, array $specialties = []): array
    {
        if ($search !== '' || $specialties || $page > 5) {
            return $this->load($request, $locale, $page, $search, $sort, $specialties);
        }

        $generation = Cache::get(self::GENERATION, 'initial');
        $key = "designer-directory:v2:$generation:{$locale->locale}:$page:$sort";

        return Cache::remember($key, 30, fn () => $this->load($request, $locale, $page, $search, $sort));
    }

    public function guide(Request $request, ContentLocale $locale): array
    {
        $rows = $this->eligible($locale)->where('users.guide_consent', true)
            ->orderByDesc('latest')->orderByDesc('users.id')->limit(8)->get();

        return $this->cards($request, $locale, $rows);
    }

    /** Approved designers with at least one published product or design, with their card data. */
    private function eligible(ContentLocale $locale): Builder
    {
        $counts = ProductOffer::visibleIn($locale)->whereNotNull('products.designer_id')
            ->leftJoin('studio_work_products as published', fn (JoinClause $join) => $join
                ->on('published.product_id', 'products.id')->where('published.stopped', false)
                // Counted only where the designs tab of this language can list it (F-431, F-438).
                ->where('published.customizable', true)->whereIn('published.product_model_id', ProductModel::publishedRaw()
                    ->join('catalog_raw_model_translations as raw_text', 'raw_text.product_model_id', 'product_models.id')
                    ->where('raw_text.locale', $locale->locale)->select('product_models.id')))
            ->select('products.designer_id')
            ->selectRaw('COUNT(*) AS products_count')
            ->selectRaw('COUNT(DISTINCT published.studio_work_id) AS designs_count')
            ->selectRaw('MAX(products.published_at) AS latest')
            ->groupBy('products.designer_id');

        return PublicDesignerProfile::query($locale)
            ->joinSub($counts, 'visible_products', 'visible_products.designer_id', '=', 'users.id')
            ->leftJoin('media as avatars', function (JoinClause $join) {
                $join->on('avatars.id', '=', 'users.avatar_id')
                    ->where('avatars.is_private', false)->whereNull('avatars.deleted_at');
            })
            ->select('users.id', 'users.artist_specialties', 'visible_products.products_count', 'visible_products.designs_count',
                'visible_products.latest', 'avatars.path as avatar_path', 'avatars.disk as avatar_disk')
            ->selectRaw(PublicDesignerProfile::name().' AS name')
            ->selectRaw(PublicDesignerProfile::slug().' AS slug');
    }

    private function load(Request $request, ContentLocale $locale, int $page, string $search, string $sort, array $specialties = []): array
    {
        $query = $this->eligible($locale);
        // Only the fields that some listed designer has are offered (F-433).
        $offered = (clone $query)->whereNotNull('users.artist_specialties')->pluck('users.artist_specialties')
            ->flatMap(fn ($json) => (array) json_decode($json, true))->unique();
        CatalogNameSearch::apply($query, $search, PublicDesignerProfile::name());
        if ($specialties) {
            $query->where(function (Builder $any) use ($specialties) {
                foreach ($specialties as $specialty) $any->orWhereJsonContains('users.artist_specialties', $specialty);
            });
        }
        if ($sort === 'popular') {
            $query->leftJoin('catalog_sales as sales', fn (JoinClause $join) => $join->on('sales.item_id', 'users.id')
                ->where('sales.type', 'designer'))->orderByRaw('COALESCE(sales.units, 0) DESC')->orderByDesc('latest');
        } elseif ($sort === 'alphabetical') {
            $query->orderBy('name');
        } else {
            $query->orderByDesc('latest');
        }
        $paginator = $query->orderByDesc('users.id')->paginate(24, page: $page);

        return [
            'data' => $this->cards($request, $locale, $paginator->getCollection()),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'specialties' => collect(PublicDesignerProfile::SPECIALTIES)->filter(fn ($key) => $offered->contains($key))->values()->all(),
        ];
    }

    private function cards(Request $request, ContentLocale $locale, \Illuminate\Support\Collection $rows): array
    {
        $samples = $this->samples($locale, $rows->pluck('id')->all());
        foreach ($rows as $row) $row->samples = $samples[$row->id] ?? [];

        return PublicDesignerCardResource::collection($rows)->resolve($request);
    }

    /** The images of the three newest works of each designer; one work counts once. */
    private function samples(ContentLocale $locale, array $designers): array
    {
        if (!$designers) return [];
        $rows = ProductOffer::visibleIn($locale)->whereIn('products.designer_id', $designers)
            ->leftJoin('studio_work_products as sample', 'sample.product_id', 'products.id')
            ->orderByDesc('products.published_at')->orderByDesc('products.id')
            ->select('products.designer_id', 'products.id', 'sample.studio_work_id')
            ->selectRaw("COALESCE(NULLIF(products.main_image_url, ''), (SELECT images.url FROM product_images AS images
                WHERE images.product_id = products.id ORDER BY images.is_primary DESC, images.position, images.id LIMIT 1)) AS image")
            ->get();
        $result = $seen = [];
        foreach ($rows as $row) {
            $work = $row->studio_work_id ? "work-$row->studio_work_id" : "product-$row->id";
            if (isset($seen[$work]) || !$row->image || count($result[$row->designer_id] ?? []) >= 3) continue;
            $seen[$work] = true;
            $result[$row->designer_id][] = $row->image;
        }

        return $result;
    }

    /** Addresses of the pages that search engines may list: designers with published work. */
    public function addresses(ContentLocale $locale): array
    {
        return $this->eligible($locale)->orderBy('users.id')->get()->pluck('slug')->all();
    }

    public static function avatarUrl(?string $path, ?string $disk): ?string
    {
        return $path ? (new Media(['disk' => $disk, 'path' => $path]))->url : null;
    }
}
