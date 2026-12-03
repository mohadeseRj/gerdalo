<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Policies\TaxonomyPolicy;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class TaxonomyEditor
{
    public function save(Request $request, array $data, ?CatalogTaxonomy $current): CatalogTaxonomy
    {
        $id = $request->route('id');
        $type = $request->route('type');
        $actor = $request->user();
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
                $query = TaxonomyPolicy::visibleTo($request->user(), $request->route('type'));
                $entry = $id ? $query->lockForUpdate()->findOrFail($id) : CatalogTaxonomy::forType($type);
                $before = $id ? $this->snapshot($entry) : null;
                abort_if($id && $entry->version !== (int) $data['version'], 409);
                if (!$id && $owner !== null && $query->ownedByDesigner($owner)->count() >= config('catalog.taxonomies.designer_'.$type.'s')) {
                    throw ValidationException::withMessages(['translations' => 'The designer entry limit was reached.']);
                }
                $oldTranslations = $before['translations'] ?? [];
                $changes = AdminTranslationService::prepare($type, $data['translations'] ?? [], $oldTranslations);
                TaxonomyPolicy::authorizeChanges($actor, $data, $changes, $before);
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

        return $entry;
    }

    public function destroy(Request $request, array $data, CatalogTaxonomy $current): void
    {
        $id = $request->route('id');
        DB::transaction(function () use ($request, $id, $current, $data) {
            if ($current->designer_id !== null) {
                $designer = User::query()->lockForUpdate()->find($current->designer_id);
                abort_unless($request->user()->isAdmin() || ($designer && DesignerAccess::allowsPanel($designer)), 403);
            }
            $entry = TaxonomyPolicy::visibleTo($request->user(), $request->route('type'))->lockForUpdate()->findOrFail($id);
            abort_unless($entry->version === (int) $data['version'], 409);
            $before = $this->snapshot($entry);
            $entry->delete();
            TaxonomyMembership::audit($request->user(), $entry, 'delete', $before, $this->snapshot($entry));
        });
    }

    private function snapshot(CatalogTaxonomy $entry): array
    {
        return $entry->only(['designer_id', 'is_active', 'is_blocked', 'position', 'image_path', 'version', 'deleted_at']) + [
            'translations' => $entry->translationMap($entry->translations()->get()),
            'product_ids' => $entry->products()->pluck('products.id')->all(),
        ];
    }
}
