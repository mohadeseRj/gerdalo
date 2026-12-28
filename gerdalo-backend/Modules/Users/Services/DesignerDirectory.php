<?php

namespace Modules\Users\Services;

use App\Services\CatalogNameSearch;
use App\Services\ContentLocale;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Services\ProductOffer;
use Modules\Users\Http\Resources\Api\V1\PublicDesignerCardResource;

final class DesignerDirectory
{
    public const SORTS = ['newest', 'popular', 'alphabetical'];

    private const GENERATION = 'designer-directory:generation';

    public static function invalidate(): void
    {
        DB::afterCommit(fn () => Cache::forever(self::GENERATION, (string) Str::uuid()));
    }

    public function page(Request $request, ContentLocale $locale, int $page, string $search, string $sort): array
    {
        if ($search !== '' || $page > 5) {
            return $this->load($request, $locale, $page, $search, $sort);
        }

        $generation = Cache::get(self::GENERATION, 'initial');
        $key = "designer-directory:v1:$generation:{$locale->locale}:$page:$sort";

        return Cache::remember($key, 30, fn () => $this->load($request, $locale, $page, $search, $sort));
    }

    public function guide(Request $request, ContentLocale $locale): array
    {
        return $this->load($request, $locale, 1, '', 'newest', true)['data'];
    }

    private function load(Request $request, ContentLocale $locale, int $page, string $search, string $sort, bool $guide = false): array
    {
        $counts = ProductOffer::visibleIn($locale)->whereNotNull('products.designer_id')
            ->select('products.designer_id')
            ->selectRaw('COUNT(*) AS products_count')
            ->groupBy('products.designer_id');
        $query = PublicDesignerProfile::query($locale)
            ->joinSub($counts, 'visible_products', 'visible_products.designer_id', '=', 'users.id')
            ->leftJoin('media as avatars', function (JoinClause $join) {
                $join->on('avatars.id', '=', 'users.avatar_id')
                    ->where('avatars.is_private', false)->whereNull('avatars.deleted_at');
            })
            ->whereNotNull('dt.slug')->whereRaw('TRIM(dt.slug) <> ?', [''])
            ->whereNotNull('dt.name')->whereRaw('TRIM(dt.name) <> ?', [''])
            ->select('dt.slug', 'dt.name', 'dt.description', 'visible_products.products_count',
                'avatars.path as avatar_path', 'avatars.disk as avatar_disk');

        CatalogNameSearch::apply($query, $search, 'dt.name');
        match ($sort) {
            'popular' => $query->orderByDesc('visible_products.products_count'),
            'alphabetical' => $query->orderBy('dt.name'),
            default => $query->orderByDesc('users.created_at'),
        };
        if ($guide) {
            $query->where('users.is_active', true)->where('users.guide_consent', true)
                ->where('users.designer_status', 'approved')->addSelect('users.artist_specialties');
            return ['data' => PublicDesignerCardResource::collection($query->limit(8)->get())->resolve($request)];
        }
        $paginator = $query->orderByDesc('users.id')->paginate(24, page: $page);

        return [
            'data' => PublicDesignerCardResource::collection($paginator->getCollection())->resolve($request),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
        ];
    }
}
