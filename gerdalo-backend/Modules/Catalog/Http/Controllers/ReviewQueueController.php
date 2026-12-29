<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Feedback\BuyerReviews;
use Modules\Catalog\Services\Feedback\ProductQuestions;
use Modules\Catalog\Services\Feedback\Subjects;

/** Reviews and questions waiting for the team, oldest first (F-392). */
final class ReviewQueueController
{
    /** An opened item carries the colleague's name for this long. */
    private const CLAIM_MINUTES = 15;

    private const QUEUES = ['review' => ['catalog_reviews', 'submitted_at'], 'question' => ['catalog_questions', 'created_at']];

    public function index(Request $request)
    {
        [$table, $order] = self::QUEUES[$this->kind($request)];
        $page = DB::table($table)->where('status', 'pending')->orderBy($order)->orderBy('id')->paginate(20);
        $names = Subjects::names($page->items(), 'fa');
        $reviewers = $this->people(collect($page->items())->filter(fn ($row) => $this->claimed($row))->pluck('reviewer_id'));
        $page->through(fn ($row) => [
            'id' => (int) $row->id, 'name' => $names[$row->subject_type.':'.$row->subject_id]['name'] ?? '',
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
        // The first colleague to open an item holds its name; an old hold gives way.
        DB::table($table)->where('id', $id)->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('reviewer_id')->orWhere('reviewer_id', $request->user()->id)
                ->orWhere('opened_at', '<', now()->subMinutes(self::CLAIM_MINUTES)))
            ->update(['reviewer_id' => $request->user()->id, 'opened_at' => now()]);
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

    public function decide(Request $request, BuyerReviews $reviews, ProductQuestions $questions)
    {
        $id = (int) $request->route('id');
        $kind = $this->kind($request);
        if ($kind === 'review') {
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
        [$table, $order] = self::QUEUES[$kind];

        return $this->private([
            'next' => DB::table($table)->where('status', 'pending')->orderBy($order)->orderBy('id')->value('id'),
        ]);
    }

    private function kind(Request $request): string
    {
        return $request->route('kind');
    }

    private function counts(): array
    {
        return array_map(fn (array $queue) => DB::table($queue[0])->where('status', 'pending')->count(), self::QUEUES);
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
