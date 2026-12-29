<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\AdminTranslationService;
use Modules\Catalog\Services\CollectionReview;
use Modules\Catalog\Services\CollectionShelf;
use Modules\Catalog\Services\Feedback\BuyerReviews;
use Modules\Catalog\Services\Feedback\ProductQuestions;
use Modules\Catalog\Services\Feedback\Subjects;

/** Reviews and questions waiting for the team, oldest first (F-392). */
final class ReviewQueueController
{
    /** An opened item carries the colleague's name for this long. */
    private const CLAIM_MINUTES = 15;

    private const QUEUES = ['review' => ['catalog_reviews', 'submitted_at'], 'question' => ['catalog_questions', 'created_at'],
        'profile' => ['designer_profile_reviews', 'submitted_at'], 'collection' => ['catalog_collections', 'submitted_at']];

    /** The rows of one queue that still wait for a decision. */
    private function waiting(string $kind)
    {
        $query = DB::table(self::QUEUES[$kind][0]);

        return $kind === 'collection' ? $query->where('review_status', 'pending')->whereNull('deleted_at')
            : $query->where('status', 'pending');
    }

    public function studio(Request $request)
    {
        $items = null;
        foreach (['profile', 'collection', 'design'] as $kind) {
            if ($kind === 'design' && !$request->user()->can('designers.designs.view')) {
                continue;
            }
            $query = $kind === 'design'
                ? DB::table('studio_works')->where('status', 'pending_review')
                : $this->waiting($kind);
            $query->select('id', 'submitted_at', 'reviewer_id', 'opened_at')->selectRaw('? as kind', [$kind]);
            $items = $items ? $items->unionAll($query) : $query;
        }
        $page = DB::query()->fromSub($items, 'pending')->orderBy('submitted_at')->orderBy('kind')->orderBy('id')->paginate(20);
        $rows = collect($page->items());
        $reviewers = $this->people($rows->filter(fn ($row) => $this->claimed($row))->pluck('reviewer_id'));
        $profiles = $this->people($rows->where('kind', 'profile')->pluck('id'));
        $collections = $this->collectionNames($rows->where('kind', 'collection'));
        $designs = DB::table('studio_works')->whereIn('id', $rows->where('kind', 'design')->pluck('id'))->pluck('name', 'id');
        $page->through(fn ($row) => [
            'id' => (int) $row->id, 'kind' => $row->kind, 'date' => $this->time($row->submitted_at),
            'name' => match ($row->kind) {
                'profile' => $profiles[$row->id] ?? '',
                'design' => $designs[$row->id] ?? '',
                default => $collections[$row->id] ?? '',
            },
            'reviewer' => $this->claimed($row) ? ($reviewers[$row->reviewer_id] ?? null) : null,
        ]);

        return $this->private($page->toArray() + ['counts' => $this->counts()]);
    }

    public function index(Request $request)
    {
        $kind = $this->kind($request);
        $order = self::QUEUES[$kind][1];
        $page = $this->waiting($kind)->orderBy($order)->orderBy('id')->paginate(20);
        if ($kind === 'profile') {
            $names = $this->people(collect($page->items())->pluck('id'));
        } elseif ($kind === 'collection') {
            $names = $this->collectionNames(collect($page->items()));
        } else {
            $names = Subjects::names($page->items(), 'fa');
        }
        $reviewers = $this->people(collect($page->items())->filter(fn ($row) => $this->claimed($row))->pluck('reviewer_id'));
        $page->through(fn ($row) => [
            'id' => (int) $row->id, 'name' => in_array($kind, ['profile', 'collection']) ? ($names[$row->id] ?? '')
                : ($names[$row->subject_type.':'.$row->subject_id]['name'] ?? ''),
            'date' => $this->time($row->$order),
            'reviewer' => $this->claimed($row) ? ($reviewers[$row->reviewer_id] ?? null) : null,
        ]);

        return response()->json($page->toArray() + ['counts' => $this->counts()])->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request)
    {
        $id = (int) $request->route('id');
        $kind = $this->kind($request);
        [$table] = self::QUEUES[$kind];
        if ($kind === 'profile') return $this->profile($request, $id);
        if ($kind === 'collection') return $this->collection($request, $id);
        $this->claim($request, $kind, $id);
        $row = DB::table($table)->where('id', $id)->first();
        abort_unless($row, 404);
        $name = Subjects::names([$row], 'fa')[$row->subject_type.':'.$row->subject_id] ?? null;
        $author = DB::table('users')->where('id', $row->user_id)->first(['first_name', 'last_name']);
        $data = [
            'id' => (int) $row->id, 'status' => $row->status, 'type' => $row->subject_type,
            'name' => $name['name'] ?? '', 'slug' => $name['slug'] ?? null,
            'author' => Subjects::displayName($author?->first_name, $author?->last_name, 'fa'),
            'reviewer' => $row->reviewer_id && (int) $row->reviewer_id !== $request->user()->id && $this->claimed($row)
                ? $this->people(collect([$row->reviewer_id]))->get($row->reviewer_id) : null,
            'body' => $row->body,
        ];
        if ($kind === 'question') return $this->private($data + ['date' => $this->time($row->created_at)]);
        $label = json_decode($row->label, true)['fa'] ?? [];

        return $this->private($data + [
            'date' => $this->time($row->submitted_at), 'rating' => (int) $row->rating,
            'color' => $label['color'] ?? null, 'size' => $label['size'] ?? null, 'model' => $label['model'] ?? null,
            'images' => json_decode($row->images, true), 'hidden' => json_decode($row->hidden ?? '[]', true),
            'version' => (int) $row->version,
            // What is on the site now, when this is an edit of a published review.
            'published' => $row->published === null ? null : json_decode($row->published, true),
        ]);
    }

    /** Only the name and cover are reviewed, the live ones beside the new ones (F-392, F-455). */
    private function collection(Request $request, int $id)
    {
        $this->claim($request, 'collection', $id);
        $row = DB::table('catalog_collections')->where('id', $id)->whereNotNull('designer_id')->whereNull('deleted_at')->first();
        abort_unless($row, 404);
        $names = DB::table('content_translations')->where('collection_id', $id)->pluck('name', 'locale')->all();
        $proposal = json_decode($row->proposal ?? 'null', true) ?? [];
        $live = $row->published_at !== null;

        return $this->private([
            'id' => (int) $row->id, 'status' => $row->review_status === 'pending' ? 'pending' : 'decided',
            'version' => (int) $row->version,
            'name' => $names['fa'] ?? reset($names) ?: '',
            'author' => $this->people(collect([$row->designer_id]))->get($row->designer_id),
            'reviewer' => $row->reviewer_id && (int) $row->reviewer_id !== $request->user()->id && $this->claimed($row)
                ? $this->people(collect([$row->reviewer_id]))->get($row->reviewer_id) : null,
            'date' => $row->submitted_at ? $this->time($row->submitted_at) : null,
            'proposed' => ['names' => (object) array_filter(($proposal['names'] ?? []) + $names, fn ($name) => filled($name)),
                'image_url' => CollectionShelf::url(array_key_exists('image', $proposal) ? $proposal['image'] : $row->image_path)],
            'published' => $live ? ['names' => (object) array_filter($names, fn ($name) => filled($name)),
                'image_url' => CollectionShelf::url($row->image_path)] : null,
        ]);
    }

    private function profile(Request $request, int $id)
    {
        $this->claim($request, 'profile', $id);
        $row = DB::table('designer_profile_reviews')->where('id', $id)->first();
        abort_unless($row, 404);
        $owner = \Modules\Users\Models\User::query()->designers()->findOrFail($id);
        $proposal = json_decode($row->proposal, true);
        $current = AdminTranslationService::map('designer', [$id])[$id] ?? [];
        $version = function (array $translations, array $links, ?int $avatar) {
            return [
                'names' => array_map(fn ($value) => $value['name'] ?? '', $translations),
                'bios' => array_map(fn ($value) => strip_tags($value['description'] ?? ''), $translations),
                'links' => $links,
                'image_url' => (new \Modules\Users\Models\User(['avatar_id' => $avatar]))->getAvatarForApi()['url'] ?? null,
            ];
        };
        $author = $this->people(collect([$id]))->get($id);

        return $this->private([
            'id' => $id, 'status' => $row->status, 'author' => $author, 'name' => $author,
            'version' => $owner->designer_profile_version, 'date' => $this->time($row->submitted_at),
            'reviewer' => $this->claimed($row) && $row->reviewer_id != $request->user()->id
                ? $this->people(collect([$row->reviewer_id]))->get($row->reviewer_id) : null,
            'proposed' => $version(array_replace($current, $proposal['translations'] ?? []),
                $proposal['links'] ?? $owner->artist_links ?? [], array_key_exists('avatar_id', $proposal) ? $proposal['avatar_id'] : $owner->avatar_id),
            'published' => $version($current, $owner->artist_links ?? [], $owner->avatar_id),
        ]);
    }

    private function collectionNames($rows): array
    {
        $names = DB::table('content_translations')->whereIn('collection_id', $rows->pluck('id'))
            ->orderByRaw("CASE WHEN locale = 'fa' THEN 0 ELSE 1 END")->get(['collection_id', 'name'])
            ->groupBy('collection_id')->map(fn ($group) => $group->first()->name)->all();
        foreach ($rows as $row) {
            $new = json_decode($row->proposal ?? 'null', true)['names']['fa'] ?? null;
            if ($new) $names[$row->id] = $new;
        }

        return $names;
    }

    /** The first colleague to open an item holds its name; an old hold gives way. */
    private function claim(Request $request, string $kind, int $id): void
    {
        $this->waiting($kind)->where('id', $id)
            ->where(fn ($q) => $q->whereNull('reviewer_id')->orWhere('reviewer_id', $request->user()->id)
                ->orWhere('opened_at', '<', now()->subMinutes(self::CLAIM_MINUTES)))
            ->update(['reviewer_id' => $request->user()->id, 'opened_at' => now()]);
    }

    public function image(Request $request)
    {
        ['id' => $id, 'image' => $image] = $request->route()->parameters();
        $id = (int) $id;
        $row = DB::table('catalog_reviews')->where('id', $id)->first(['images', 'published']);
        abort_unless($row && in_array($image, [...json_decode($row->images, true),
            ...(json_decode($row->published ?? 'null', true)['images'] ?? [])], true)
            && BuyerReviews::disk()->exists(BuyerReviews::path($id, $image)), 404);

        return response(BuyerReviews::disk()->get(BuyerReviews::path($id, $image)), 200, [
            'Content-Type' => 'image/webp', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function decide(Request $request, BuyerReviews $reviews, ProductQuestions $questions, CollectionReview $collections)
    {
        $id = (int) $request->route('id');
        $kind = $this->kind($request);
        if (in_array($kind, ['collection', 'profile'])) {
            $data = $request->validate([
                'action' => 'required|in:approve,changes', 'version' => 'required|integer|min:1',
                'reason' => 'required_if:action,changes|nullable|string|max:500',
            ]);
            if ($kind === 'profile') {
                app(\Modules\Users\Services\DesignerProfileEditor::class)->decide($request, $id, $data);
            } else {
                $collections->decide($request->user(), $id, (int) $data['version'], $data['action'] === 'approve',
                    isset($data['reason']) ? trim($data['reason']) : null);
            }
        } elseif ($kind === 'review') {
            $data = $request->validate([
                'action' => 'required|in:approve,reject', 'version' => 'required|integer|min:1',
                'hidden' => 'sometimes|array|max:5', 'hidden.*' => 'uuid',
                'reason' => 'required_if:action,reject|nullable|string|max:500',
            ]);
            $reviews->decide($request->user(), $id, (int) $data['version'], $data['action'] === 'approve',
                array_values($data['hidden'] ?? []), $data['reason'] ?? null);
        } else {
            $data = $request->validate([
                'action' => 'required|in:answer,hide',
                'answer' => 'required_if:action,answer|nullable|string|max:2000',
                'reason' => 'required_if:action,hide|nullable|string|max:500',
            ]);
            $questions->decide($request->user(), $id, $data['action'] === 'answer' ? trim($data['answer']) : null, $data['reason'] ?? null);
        }
        $order = self::QUEUES[$kind][1];

        return $this->private([
            'next' => $this->waiting($kind)->orderBy($order)->orderBy('id')->value('id'),
        ]);
    }

    private function kind(Request $request): string
    {
        return $request->route('kind');
    }

    private function counts(): array
    {
        return collect(self::QUEUES)->map(fn ($queue, string $kind) => $this->waiting($kind)->count())->all();
    }

    private function claimed(object $row): bool
    {
        return $row->reviewer_id && $row->opened_at
            && Carbon::parse($row->opened_at, config('app.timezone'))->gt(now()->subMinutes(self::CLAIM_MINUTES));
    }

    private function people($ids)
    {
        return DB::table('users')->whereIn('id', $ids->filter()->unique())->get(['id', 'first_name', 'last_name'])
            ->mapWithKeys(fn ($user) => [$user->id => trim($user->first_name.' '.$user->last_name)]);
    }

    private function time(string $value): string
    {
        return Carbon::parse($value, config('app.timezone'))->toIso8601String();
    }

    private function private(mixed $data)
    {
        return response()->json($data)->header('Cache-Control', 'private, no-store');
    }
}
