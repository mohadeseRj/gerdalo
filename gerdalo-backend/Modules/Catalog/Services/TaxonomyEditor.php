<?php

namespace Modules\Catalog\Services;

use App\Models\Language;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Policies\TaxonomyPolicy;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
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
                    $designer = User::query()->designers()->lockForUpdate()->find($owner);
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
                // A designer's name and cover are published by review, not by the designer (F-452).
                $reviewed = $type === 'collection' && $owner !== null && !$actor->isAdmin();
                $wasActive = (bool) $entry->is_active;
                $oldTranslations = $before['translations'] ?? [];
                $changes = $reviewed ? [] : AdminTranslationService::prepare($type, $data['translations'] ?? [], $oldTranslations);
                TaxonomyPolicy::authorizeChanges($actor, $data, $changes, $before);
                if (!$id) {
                    $entry->fill(['designer_id' => $owner, 'is_active' => true, 'is_blocked' => false, 'version' => 1]);
                } else {
                    $entry->version++;
                }
                $entry->fill(array_intersect_key($data, array_flip(['is_active', 'is_blocked', 'position'])));
                if ($type === 'collection') {
                    foreach (['starts_at', 'ends_at'] as $time) {
                        if (array_key_exists($time, $data)) {
                            $entry->$time = $data[$time] === null ? null : Carbon::parse($data[$time])->setTimezone(config('app.timezone'));
                        }
                    }
                    if ($entry->starts_at && $entry->ends_at && $entry->ends_at <= $entry->starts_at) {
                        throw ValidationException::withMessages(['ends_at' => 'The end time must be after the start time.']);
                    }
                    if (array_key_exists('seo', $data)) $entry->seo = $data['seo'];
                    if (array_key_exists('is_blocked', $data)) {
                        $entry->stop_reason = $data['is_blocked'] ? ($data['stop_reason'] ?? $entry->stop_reason) : null;
                    }
                }
                if ($type === 'collection' && ($request->hasFile('image') || ($data['remove_image'] ?? false))) {
                    // The cover of a published designer collection waits for approval, so the live one stays.
                    $waits = $reviewed && $entry->published_at;
                    $oldImage = $waits ? null : $entry->image_path;
                    if ($request->hasFile('image')) {
                        $encoded = RasterImage::catalogPreview($request->file('image'));
                        $newImage = 'catalog/collections/'.Str::uuid().'.webp';
                        abort_unless($disk->put($newImage, $encoded, 'public'), 500);
                    }
                    if (!$waits) $entry->image_path = $newImage;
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
                    if ($type === 'collection') TaxonomyMembership::assertPublishedAdditions($entry, $data['product_ids']);
                    TaxonomyMembership::sync($entry, $data['product_ids']);
                }
                if ($reviewed) {
                    $this->designerContent($entry, $data, $newImage, (bool) ($data['remove_image'] ?? false));
                    if ($id && !$wasActive && $entry->is_active && ($entry->published_at || $entry->review_status === 'pending')) {
                        CollectionRules::assertRoom($owner, $entry->id);
                    }
                    $entry->save();
                } elseif ($type === 'collection' && $owner === null && !$entry->published_at
                    && $entry->translations()->where('status', 'published')->exists()) {
                    CollectionRules::assertComplete($entry, $entry->image_path);
                    $entry->published_at = now();
                    $entry->save();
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

    /** What the designer writes: live at once, except the name and cover of a published collection. */
    private function designerContent(CatalogCollection $entry, array $data, ?string $image, bool $removeImage): void
    {
        $input = array_map(fn (array $row) => array_intersect_key($row, array_flip(['name', 'description'])), $data['translations'] ?? []);
        $existing = $entry->translationMap($entry->translations()->get());
        $changes = AdminTranslationService::prepare('collection', $input, $existing);
        $default = Language::defaultCode();
        $new = !$existing;
        if (($new || array_key_exists('name', $input[$default] ?? [])) && blank($changes[$default]['name'] ?? null)) {
            throw ValidationException::withMessages(["translations.$default.name" => 'The collection needs a name.']);
        }
        $proposal = $entry->proposal ?? [];
        $changed = false;
        foreach ($changes as $code => $row) {
            $current = $entry->translations()->where('locale', $code)->first();
            $name = $row['name'] ?? null;
            $values = array_key_exists('description', $input[$code]) ? ['description' => $row['description']] : [];
            if (!$entry->published_at) {
                if (array_key_exists('name', $input[$code])) {
                    $values += ['name' => $name, 'slug' => blank($name) ? null : CollectionSlugs::free($entry, $code, $name)];
                }
                $values['status'] = 'draft';
            } elseif (array_key_exists('name', $input[$code])) {
                $next = (string) $name === (string) $current?->name ? null : (string) $name;
                if (($proposal['names'][$code] ?? null) !== $next) $changed = true;
                if ($next === null) unset($proposal['names'][$code]);
                else $proposal['names'][$code] = $next;
            }
            if ($values) $entry->translations()->updateOrCreate(['locale' => $code], $values);
        }
        if (!$entry->published_at) return;

        if ($removeImage && !$image) {
            // A published collection keeps a cover; only a waiting one can be taken back.
            if (!array_key_exists('image', $proposal)) {
                throw ValidationException::withMessages(['image' => 'A published collection needs a cover.']);
            }
        }
        if ($image || $removeImage) {
            $waiting = $proposal['image'] ?? null;
            if ($waiting) DB::afterCommit(fn () => Storage::disk(config('catalog.images.disk'))->delete($waiting));
            unset($proposal['image']);
            if ($image) $proposal['image'] = $image;
            $changed = true;
        }
        if (empty($proposal['names'])) unset($proposal['names']);
        $entry->proposal = $proposal ?: null;
        if (!$proposal) {
            $entry->review_status = $entry->review_note = null;
        } elseif ($changed && $entry->review_status !== 'pending') {
            $entry->fill(['review_status' => 'pending', 'review_note' => null, 'submitted_at' => now(),
                'reviewer_id' => null, 'opened_at' => null]);
            NoticePublisher::admins('admin_review');
        }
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
            if ($entry instanceof CatalogCollection) {
                $paths = array_filter([$entry->image_path, $entry->proposal['image'] ?? null]);
                $entry->translations()->delete();
                $entry->forceDelete();
                DB::afterCommit(fn () => Storage::disk(config('catalog.images.disk'))->delete($paths));
            } else {
                $entry->delete();
            }
            TaxonomyMembership::audit($request->user(), $entry, 'delete', $before, $this->snapshot($entry));
        });
    }

    private function snapshot(CatalogTaxonomy $entry): array
    {
        return $entry->only(['designer_id', 'is_active', 'is_blocked', 'position', 'image_path', 'version', 'deleted_at',
            'published_at', 'review_status', 'proposal', 'stop_reason', 'starts_at', 'ends_at', 'seo']) + [
            'translations' => $entry->translationMap($entry->translations()->get()),
            'product_ids' => $entry->products()->pluck('products.id')->all(),
        ];
    }
}
