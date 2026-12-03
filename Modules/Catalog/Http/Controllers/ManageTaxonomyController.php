<?php

namespace Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\RasterImage;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class ManageTaxonomyController extends Controller
{
    public const PERMISSIONS = [
        'catalog.taxonomies.view' => 'View collections and tags',
        'catalog.taxonomies.create' => 'Create collections and tags',
        'catalog.taxonomies.update' => 'Edit collection and tag content',
        'catalog.taxonomies.membership' => 'Change collection and tag membership',
        'catalog.taxonomies.publish' => 'Set collection and tag translation publication',
        'catalog.taxonomies.moderate' => 'Activate and deactivate collections and tags',
        'catalog.taxonomies.image' => 'Manage collection images',
        'catalog.taxonomies.delete' => 'Delete collections and tags',
    ];

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'designer_id' => ['sometimes', 'integer', 'min:0'],
            'status' => ['sometimes', 'in:active,inactive,blocked'],
            'q' => ['sometimes', 'nullable', 'string', 'max:200'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
        ]);
        $query = $this->scope($request)->with(['translations', 'designer:id,first_name,last_name']);
        if ($request->user()->isAdmin() && isset($data['designer_id'])) {
            $query->where('designer_id', (int) $data['designer_id'] ?: null);
        }
        match ($data['status'] ?? null) {
            'active' => $query->where('is_active', true)->where('is_blocked', false),
            'inactive' => $query->where('is_active', false),
            'blocked' => $query->where('is_blocked', true),
            default => null,
        };
        if (filled($data['q'] ?? null)) {
            $term = self::searchTerm($data['q']);
            $query->whereHas('translations', fn (Builder $translated) => $translated
                ->whereRaw("name LIKE ? ESCAPE '!'", [$term])->orWhereRaw("slug LIKE ? ESCAPE '!'", [$term]));
        }
        $this->countProducts($query, ContentLocale::fromRequest($request));
        if ($request->route('type') === 'collection') {
            $query->orderBy('position');
        }

        return response()->json($query->orderByDesc('id')->paginate(25)
            ->through(fn (CatalogTaxonomy $entry) => $this->present($entry)));
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->detail($this->scope($request)
            ->findOrFail($request->route('id')), ContentLocale::fromRequest($request))]);
    }

    public function choices(Request $request): JsonResponse
    {
        $data = $request->validate([
            'designer_id' => ['sometimes', 'integer', 'min:1'],
            'q' => ['sometimes', 'nullable', 'string', 'max:200'],
        ]);
        $owner = $request->user()->isAdmin() ? ($data['designer_id'] ?? null) : $request->user()->id;
        abort_if($request->route('type') === 'tag' && $owner === null, 422);
        $query = TaxonomyMembership::candidates($owner);
        if (filled($data['q'] ?? null)) {
            $term = self::searchTerm($data['q']);
            $query->where(fn (Builder $matches) => $matches
                ->whereRaw("products.name LIKE ? ESCAPE '!'", [$term])
                ->orWhereHas('translations', fn (Builder $translated) => $translated->whereRaw("name LIKE ? ESCAPE '!'", [$term])));
        }

        return response()->json($query->latest('id')->paginate(25, ['id', 'name', 'designer_id', 'status', 'review_status']));
    }

    public function designers(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => ['sometimes', 'nullable', 'string', 'max:200']]);
        $query = User::query()->where('type', User::TYPE_DESIGNER);
        if (filled($data['q'] ?? null)) {
            $term = self::searchTerm($data['q']);
            $query->where(fn (Builder $matches) => $matches->whereRaw("first_name LIKE ? ESCAPE '!'", [$term])
                ->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$term]));
        }

        return response()->json($query->orderBy('last_name')->orderBy('id')->paginate(25, ['id', 'first_name', 'last_name']));
    }

    public function save(Request $request): JsonResponse
    {
        if ($request->has('payload')) {
            $part = $request->validate(['payload' => ['required', 'string', 'json']]);
            $payload = json_decode($part['payload'], true);
            if (!is_array($payload)) {
                throw ValidationException::withMessages(['payload' => 'Expected a JSON object.']);
            }
            $request->merge($payload);
        }
        $id = $request->route('id');
        $type = $request->route('type');
        $actor = $request->user();
        $current = $id ? $this->scope($request)->findOrFail($id) : null;
        $locale = ContentLocale::fromRequest($request);
        $languageCodes = Translations::languages()->pluck('code')->all();
        $rules = Translations::rules($type, $languageCodes);
        if ($id) {
            $rules['translations'][0] = 'sometimes';
        }
        $data = $request->validate($rules + [
            'designer_id' => [!$id && $actor->isAdmin() ? 'sometimes' : 'prohibited', 'nullable', 'integer', 'min:1'],
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'is_active' => [$actor->isAdmin() && $current?->designer_id !== null ? 'prohibited' : 'sometimes', 'boolean'],
            'is_blocked' => [$id && $actor->isAdmin() ? 'sometimes' : 'prohibited', 'boolean'],
            'product_ids' => ['sometimes', 'array', 'list'],
            'product_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'position' => [$type === 'collection' && $actor->isAdmin() ? 'sometimes' : 'prohibited', 'integer', 'min:0', 'max:1000000'],
            'image' => [$type === 'collection' ? 'sometimes' : 'prohibited', 'file', 'max:'.config('catalog.images.max_kb')],
            'remove_image' => [$type === 'collection' ? 'sometimes' : 'prohibited', 'boolean'],
        ]);
        $owner = $actor->isAdmin() ? ($id ? $current->designer_id : ($data['designer_id'] ?? null)) : $actor->id;
        if ($type === 'tag' && $owner === null) {
            throw ValidationException::withMessages(['designer_id' => 'Choose a designer for this tag.']);
        }
        $disk = Storage::disk(config('catalog.images.disk'));
        $newImage = null;
        try {
            $entry = DB::transaction(function () use ($request, $data, $id, $type, $owner, $actor, $disk, &$newImage) {
                if ($owner !== null) {
                    $designer = User::query()->where('type', User::TYPE_DESIGNER)->lockForUpdate()->find($owner);
                    if (!$designer) {
                        throw ValidationException::withMessages(['designer_id' => 'The designer was not found.']);
                    }
                    abort_unless($actor->isAdmin() || DesignerAccess::allowsPanel($designer), 403);
                }
                $query = $this->scope($request);
                $entry = $id ? $query->lockForUpdate()->findOrFail($id) : CatalogTaxonomy::forType($type);
                $before = $id ? $this->snapshot($entry) : null;
                abort_if($id && $entry->version !== (int) $data['version'], 409);
                if (!$id && $owner !== null && $query->where('designer_id', $owner)->count() >= config('catalog.taxonomies.designer_'.$type.'s')) {
                    throw ValidationException::withMessages(['translations' => 'The designer entry limit was reached.']);
                }
                $oldTranslations = $before['translations'] ?? [];
                $changes = Translations::prepare($type, $data['translations'] ?? [], $oldTranslations);
                $this->authorizeChanges($actor, $data, $changes, $before);
                if (!$id) {
                    $entry->fill(['designer_id' => $owner, 'is_active' => true, 'is_blocked' => false, 'version' => 1]);
                } else {
                    $entry->version++;
                }
                $entry->fill(array_intersect_key($data, array_flip(['is_active', 'is_blocked', 'position'])));
                if ($type === 'collection' && ($request->hasFile('image') || ($data['remove_image'] ?? false))) {
                    $oldImage = $entry->image_path;
                    if ($request->hasFile('image')) {
                        $encoded = RasterImage::catalogPreview($request->file('image'));
                        $newImage = 'catalog/collections/'.Str::uuid().'.webp';
                        abort_unless($disk->put($newImage, $encoded, 'public'), 500);
                    }
                    $entry->image_path = $newImage;
                    if ($oldImage) {
                        DB::afterCommit(fn () => $disk->delete($oldImage));
                    }
                }
                $entry->save();
                foreach ($changes as $code => $row) {
                    if ($row['status'] === 'published') {
                        foreach (['name', 'slug'] as $required) {
                            if (blank($row[$required] ?? null)) {
                                throw ValidationException::withMessages(["translations.$code.$required" => 'This field is required to publish.']);
                            }
                        }
                    }
                    try {
                        $entry->translations()->updateOrCreate(['locale' => $code], $row);
                    } catch (UniqueConstraintViolationException) {
                        throw ValidationException::withMessages(["translations.$code.slug" => 'This slug is already in use.']);
                    }
                }
                if (array_key_exists('product_ids', $data)) {
                    TaxonomyMembership::sync($entry, $data['product_ids']);
                }
                TaxonomyMembership::audit($actor, $entry, $id ? 'update' : 'create', $before, $this->snapshot($entry));

                return $entry;
            });
        } catch (\Throwable $error) {
            if ($newImage !== null) {
                $disk->delete($newImage);
            }
            throw $error;
        }

        return response()->json(['data' => $this->detail($entry, $locale)], $id ? 200 : 201);
    }

    public function destroy(Request $request): JsonResponse
    {
        $id = $request->route('id');
        $current = $this->scope($request)->findOrFail($id);
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        DB::transaction(function () use ($request, $id, $current, $data) {
            if ($current->designer_id !== null) {
                $designer = User::query()->lockForUpdate()->find($current->designer_id);
                abort_unless($request->user()->isAdmin() || ($designer && DesignerAccess::allowsPanel($designer)), 403);
            }
            $entry = $this->scope($request)->lockForUpdate()->findOrFail($id);
            abort_unless($entry->version === (int) $data['version'], 409);
            $before = $this->snapshot($entry);
            $entry->delete();
            TaxonomyMembership::audit($request->user(), $entry, 'delete', $before, $this->snapshot($entry));
        });

        return response()->json(null, 204);
    }

    private function scope(Request $request): Builder
    {
        return CatalogTaxonomy::forType($request->route('type'))->newQuery()
            ->when(!$request->user()->isAdmin(), fn (Builder $query) => $query->where('designer_id', $request->user()->id));
    }

    private function countProducts(Builder $query, ContentLocale $locale): void
    {
        $public = ProductOffer::query($locale)->select('products.id');
        $query->withCount(['products', 'products as public_count' => fn (Builder $products) => $products->whereIn('products.id', $public)]);
    }

    private function detail(CatalogTaxonomy $entry, ContentLocale $locale): array
    {
        $query = $entry->newQuery()->with(['translations', 'designer:id,first_name,last_name', 'products:id,name,status,review_status']);
        $this->countProducts($query, $locale);
        $fresh = $query->findOrFail($entry->id);

        return $this->present($fresh) + ['products' => $fresh->products->map->only(['id', 'name', 'status', 'review_status'])];
    }

    private function present(CatalogTaxonomy $entry): array
    {
        return $entry->only(['id', 'designer_id', 'is_active', 'is_blocked', 'position', 'version', 'created_at', 'updated_at', 'products_count', 'public_count']) + [
            'designer' => $entry->designer,
            'image_url' => $entry->image_path ? Storage::disk(config('catalog.images.disk'))->url($entry->image_path) : null,
            'translations' => (object) $this->translationMap($entry->translations),
        ];
    }

    private function snapshot(CatalogTaxonomy $entry): array
    {
        return $entry->only(['designer_id', 'is_active', 'is_blocked', 'position', 'image_path', 'version', 'deleted_at']) + [
            'translations' => $this->translationMap($entry->translations()->get()),
            'product_ids' => $entry->products()->pluck('products.id')->all(),
        ];
    }

    private function translationMap($translations): array
    {
        return $translations->mapWithKeys(fn ($row) => [$row->locale => [
            'name' => $row->name, 'slug' => $row->slug, 'description' => $row->description,
            'status' => $row->status, 'published_at' => $row->getRawOriginal('published_at'),
        ]])->all();
    }

    private function authorizeChanges(User $actor, array $data, array $changes, ?array $before): void
    {
        if (!$actor->isAdmin()) {
            return;
        }
        foreach (['is_active' => 'moderate', 'is_blocked' => 'moderate', 'position' => 'update',
            'product_ids' => 'membership', 'image' => 'image', 'remove_image' => 'image'] as $field => $action) {
            if (array_key_exists($field, $data) && ($field === 'image' || $data[$field] != ($before[$field] ?? null))) {
                abort_unless($actor->checkPermissionTo("catalog.taxonomies.$action"), 403);
            }
        }
        foreach ($changes as $code => $row) {
            $old = $before['translations'][$code] ?? [];
            $publication = ['status' => 'draft', 'published_at' => null];
            if (array_intersect_key($row, $publication) != array_intersect_key($old + $publication, $publication)) {
                abort_unless($actor->checkPermissionTo('catalog.taxonomies.publish'), 403);
            }
            if ($before !== null && array_diff_assoc(array_diff_key($row, $publication), array_diff_key($old, $publication))) {
                abort_unless($actor->checkPermissionTo('catalog.taxonomies.update'), 403);
            }
        }
    }

    private static function searchTerm(string $value): string
    {
        return '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($value)).'%';
    }
}
