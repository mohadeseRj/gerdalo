<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Support\DesignerAccess;

/** Sending a designer collection to review, and the team's decision on its name and cover (F-392, F-452). */
final class CollectionReview
{
    public function submit(User $designer, int $id, int $version): CatalogCollection
    {
        return $this->locked($designer->id, $id, $version, function (CatalogCollection $entry, User $owner) use ($designer) {
            abort_unless(DesignerAccess::allowsPanel($owner), 403);
            abort_if($entry->review_status === 'pending' || $entry->is_blocked, 409);
            // A published collection only has something to send while a new name or cover waits.
            abort_if($entry->published_at && !$entry->proposal, 409);
            if (!$entry->published_at) {
                CollectionRules::assertComplete($entry, $entry->image_path);
                if ($entry->is_active) CollectionRules::assertRoom($owner->id, $entry->id);
            }
            $entry->fill(['review_status' => 'pending', 'review_note' => null, 'submitted_at' => now(),
                'reviewer_id' => null, 'opened_at' => null]);
            NoticePublisher::admins('admin_review');
        }, $designer, 'submit');
    }

    public function withdraw(User $designer, int $id, int $version): CatalogCollection
    {
        return $this->locked($designer->id, $id, $version, function (CatalogCollection $entry) {
            abort_unless($entry->review_status === 'pending' || $entry->review_status === 'changes', 409);
            // Giving up a change keeps the approved name and cover.
            if ($entry->published_at) $this->discard($entry);
            $entry->fill(['review_status' => null, 'review_note' => null]);
        }, $designer, 'withdraw');
    }

    public function decide(User $admin, int $id, int $version, bool $approve, ?string $reason): void
    {
        $owner = (int) CatalogCollection::query()->whereNotNull('designer_id')->findOrFail($id)->designer_id;
        $this->locked($owner, $id, $version, function (CatalogCollection $entry, User $designer) use ($approve, $reason) {
            abort_unless($entry->review_status === 'pending', 409);
            if (!$approve) {
                $entry->fill(['review_status' => 'changes', 'review_note' => $reason]);
            } else {
                if ($entry->published_at) {
                    $this->apply($entry);
                } else {
                    CollectionRules::assertComplete($entry, $entry->image_path);
                    foreach ($entry->translations()->get() as $translation) {
                        if (filled($translation->name)) $translation->update(['status' => 'published', 'published_at' => null]);
                    }
                    $entry->published_at = now();
                }
                $entry->fill(['review_status' => null, 'review_note' => null]);
            }
            $entry->fill(['reviewer_id' => null, 'opened_at' => null]);
            NoticePublisher::publish($designer, 'collection_review', ['status' => $approve
                ? ['fa' => 'تأیید شد', 'en' => 'approved'] : ['fa' => 'نیاز به اصلاح', 'en' => 'changes needed']]);
        }, $admin, $approve ? 'approve' : 'changes');
    }

    private function locked(int $owner, int $id, int $version, \Closure $change, User $actor, string $action): CatalogCollection
    {
        return DB::transaction(function () use ($owner, $id, $version, $change, $actor, $action) {
            // Every write to a designer's collections takes the designer's row first.
            $designer = User::query()->designers()->lockForUpdate()->findOrFail($owner);
            $entry = CatalogCollection::query()->ownedByDesigner($owner)->lockForUpdate()->findOrFail($id);
            abort_unless($entry->version === $version, 409);
            $before = $entry->only(['review_status', 'published_at', 'proposal', 'image_path']);
            $change($entry, $designer);
            $entry->version++;
            $entry->save();
            TaxonomyMembership::audit($actor, $entry, 'review.'.$action, $before,
                $entry->only(['review_status', 'published_at', 'proposal', 'image_path', 'review_note']));

            return $entry;
        }, 3);
    }

    private function apply(CatalogCollection $entry): void
    {
        $proposal = $entry->proposal ?? [];
        foreach ($proposal['names'] ?? [] as $code => $name) {
            $current = $entry->translations()->where('locale', $code)->first();
            if (blank($name)) {
                $current?->update(['name' => null, 'status' => 'draft']);
                continue;
            }
            // The address stays where it is when only the name changes.
            $entry->translations()->updateOrCreate(['locale' => $code], ['name' => $name, 'status' => 'published',
                'published_at' => null, 'slug' => $current?->slug ?: CollectionSlugs::free($entry, $code, $name)]);
        }
        if (array_key_exists('image', $proposal)) {
            $old = $entry->image_path;
            $entry->image_path = $proposal['image'];
            if ($old) DB::afterCommit(fn () => Storage::disk(config('catalog.images.disk'))->delete($old));
        }
        $entry->proposal = null;
    }

    private function discard(CatalogCollection $entry): void
    {
        $image = $entry->proposal['image'] ?? null;
        if ($image) DB::afterCommit(fn () => Storage::disk(config('catalog.images.disk'))->delete($image));
        $entry->proposal = null;
    }
}
