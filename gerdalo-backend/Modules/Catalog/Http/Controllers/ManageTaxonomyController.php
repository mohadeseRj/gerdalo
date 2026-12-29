<?php

namespace Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Http\Requests\Api\V1\DeleteTaxonomyRequest;
use Modules\Catalog\Http\Requests\Api\V1\SaveTaxonomyRequest;
use Modules\Catalog\Http\Requests\Api\V1\TaxonomyIndexRequest;
use Modules\Catalog\Http\Requests\Api\V1\TaxonomyProductChoicesRequest;
use Modules\Catalog\Http\Resources\Api\V1\TaxonomyResource;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Policies\TaxonomyPolicy;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\TaxonomyEditor;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Users\Models\User;

final class ManageTaxonomyController extends Controller
{
    public const PERMISSIONS = TaxonomyPolicy::PERMISSIONS;

    public function index(TaxonomyIndexRequest $request): JsonResponse
    {
        $data = $request->validated();
        $query = TaxonomyPolicy::visibleTo($request->user(), $request->route('type'))->with(['translations', 'designer:id,first_name,last_name']);
        if ($request->user()->isAdmin() && isset($data['designer_id'])) {
            $query->ownedByDesigner((int) $data['designer_id'] ?: null);
        }
        match ($data['status'] ?? null) {
            'active' => $query->where('is_active', true)->where('is_blocked', false),
            'inactive' => $query->where('is_active', false),
            'blocked' => $query->where('is_blocked', true),
            default => null,
        };
        if (filled($data['q'] ?? null)) {
            $term = $this->containsPattern(trim($data['q']));
            $query->whereHas('translations', fn (Builder $translated) => $translated
                ->whereRaw("name LIKE ? ESCAPE '!'", [$term])->orWhereRaw("slug LIKE ? ESCAPE '!'", [$term]));
        }
        $this->countProducts($query, ContentLocale::fromRequest($request));
        if ($request->route('type') === 'collection') {
            $query->orderBy('position');
        }

        return $this->panelPage($query->orderByDesc('id')->paginate(25)
            ->through(fn (CatalogTaxonomy $entry) => (new TaxonomyResource($entry))->resolve($request)));
    }

    public function show(Request $request): JsonResponse
    {
        return $this->panelData($this->detail(TaxonomyPolicy::visibleTo($request->user(), $request->route('type'))
            ->findOrFail($request->route('id')), ContentLocale::fromRequest($request), $request));
    }

    public function choices(TaxonomyProductChoicesRequest $request): JsonResponse
    {
        $data = $request->validated();
        $owner = $request->user()->isAdmin() ? ($data['designer_id'] ?? null) : $request->user()->id;
        abort_if($request->route('type') === 'tag' && $owner === null, 422);
        $query = TaxonomyMembership::candidates($owner);
        // The same endpoint also serves the filter settings, which list every product.
        if (str_ends_with($request->route()->uri(), 'collections/products')) {
            $query->whereIn('products.id', ProductOffer::visibleProducts()->select('products.id'));
        }
        if (filled($data['q'] ?? null)) {
            $term = $this->containsPattern(trim($data['q']));
            $query->where(fn (Builder $matches) => $matches
                ->whereRaw("products.name LIKE ? ESCAPE '!'", [$term])
                ->orWhereHas('translations', fn (Builder $translated) => $translated->whereRaw("name LIKE ? ESCAPE '!'", [$term])));
        }

        return $this->panelPage($query->latest('id')->paginate(25, ['id', 'name', 'designer_id', 'status', 'review_status', 'main_image_url']));
    }

    public function designers(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => ['sometimes', 'nullable', 'string', 'max:200']]);
        $query = User::query()->designers();
        if (filled($data['q'] ?? null)) {
            $term = $this->containsPattern(trim($data['q']));
            $query->where(fn (Builder $matches) => $matches->whereRaw("first_name LIKE ? ESCAPE '!'", [$term])
                ->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$term]));
        }

        return $this->panelPage($query->orderBy('last_name')->orderBy('id')->paginate(25, ['id', 'first_name', 'last_name']));
    }

    public function save(SaveTaxonomyRequest $request, TaxonomyEditor $editor): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $entry = $editor->save($request, $request->validated(), $request->current);

        return $this->panelData($this->detail($entry, $locale, $request), $request->route('id') ? 200 : 201);
    }

    public function destroy(DeleteTaxonomyRequest $request, TaxonomyEditor $editor): JsonResponse
    {
        $editor->destroy($request, $request->validated(), $request->current);

        return response()->json(null, 204);
    }

    private function countProducts(Builder $query, ContentLocale $locale): void
    {
        $public = ProductOffer::query($locale)->select('products.id');
        $query->withCount(['products', 'products as public_count' => fn (Builder $products) => $products->whereIn('products.id', $public)]);
    }

    private function detail(CatalogTaxonomy $entry, ContentLocale $locale, Request $request): array
    {
        $query = TaxonomyPolicy::visibleTo($request->user(), $entry::TYPE)->with(['translations', 'designer:id,first_name,last_name', 'products:id,name,status,review_status,main_image_url']);
        $this->countProducts($query, $locale);
        $fresh = $query->findOrFail($entry->id);

        return (new TaxonomyResource($fresh))->resolve($request) + ['products' => $fresh->products->map->only(['id', 'name', 'status', 'review_status', 'main_image_url'])];
    }
}
