<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use App\Support\RequestOnce;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Feedback\BuyerReviews;
use Modules\Catalog\Services\Feedback\ProductQuestions;
use Modules\Catalog\Services\Feedback\Subjects;

/** "My reviews and questions" of the account (F-321 to F-323). */
final class AccountFeedbackController
{
    public function __construct(private readonly BuyerReviews $reviews, private readonly ProductQuestions $questions) {}

    public function index(Request $request)
    {
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $user = $request->user();
        $mine = DB::table('catalog_reviews')->where('user_id', $user->id)->orderByDesc('submitted_at')->orderByDesc('id')->get();
        $asked = DB::table('catalog_questions')->where('user_id', $user->id)->orderByDesc('created_at')->orderByDesc('id')->get();
        $done = $mine->mapWithKeys(fn ($row) => [$row->subject_type.':'.$row->subject_id => true]);
        $waiting = BuyerReviews::received($user->id)->reject(fn ($row) => $done->has($row->subject_type.':'.$row->subject_id))->values();
        $names = Subjects::names($waiting->concat($mine)->concat($asked), $locale);

        return $this->private([
            'waiting' => $waiting->map(function ($row) use ($names, $locale) {
                return $this->item($row->subject_type, $row->subject_id, $row->label, $names, $locale) + ['order' => $row->order];
            }),
            'reviews' => $mine->map(fn ($row) => $this->review($row, $names, $locale)),
            'questions' => $asked->map(fn ($row) => $this->item($row->subject_type, $row->subject_id, null, $names, $locale) + [
                'id' => (int) $row->id, 'body' => $row->body, 'answer' => $row->answer, 'status' => $row->status,
                'date' => $this->time($row->created_at),
            ]),
        ]);
    }

    /** What this user may write on one product page. */
    public function state(Request $request)
    {
        [$type, $id] = $this->subject($request);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $row = DB::table('catalog_reviews')->where(['user_id' => $request->user()->id, 'subject_type' => $type, 'subject_id' => $id])->first();
        $received = $row || BuyerReviews::received($request->user()->id)
            ->contains(fn ($item) => $item->subject_type === $type && $item->subject_id === $id);

        return $this->private([
            'can_review' => $received,
            'review' => $row ? $this->review($row, Subjects::names([$row], $locale), $locale) : null,
        ]);
    }

    public function submit(Request $request)
    {
        [$type, $id] = $this->subject($request);
        InputText::normalizeNumbers($request, 'rating', 'version');
        $data = $request->validate([
            'rating' => 'required|integer|between:1,5',
            'body' => 'nullable|string|max:2000',
            'version' => 'required|integer|min:0',
            'keep' => 'sometimes|array|max:5', 'keep.*' => 'uuid',
            'images' => 'sometimes|array|max:5',
            'images.*' => 'file|mimetypes:image/jpeg,image/png,image/webp|max:2048|dimensions:max_width=3000,max_height=3000',
        ]);

        return $this->private(RequestOnce::run($request, fn () => ['id' => $this->reviews->submit($request->user(), $type, $id, [
            'rating' => (int) $data['rating'], 'body' => trim((string) ($data['body'] ?? '')) ?: null,
            'version' => (int) $data['version'], 'keep' => array_values($data['keep'] ?? []),
        ], array_values($request->file('images') ?? []))]));
    }

    public function destroy(Request $request)
    {
        $this->reviews->delete($request->user(), (int) $request->route('id'));

        return response()->noContent();
    }

    /** The writer sees their own pictures before they are approved. */
    public function image(Request $request)
    {
        $id = (int) $request->route('id');
        $image = (string) $request->route('image');
        $row = DB::table('catalog_reviews')->where('id', $id)->where('user_id', $request->user()->id)->first(['images']);
        abort_unless($row && in_array($image, json_decode($row->images, true), true)
            && BuyerReviews::disk()->exists(BuyerReviews::path($id, $image)), 404);

        return response(BuyerReviews::disk()->get(BuyerReviews::path($id, $image)), 200, [
            'Content-Type' => 'image/webp', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function ask(Request $request)
    {
        [$type, $id] = $this->subject($request);
        $body = trim($request->validate(['body' => 'required|string|max:1000'])['body']);

        return $this->private(RequestOnce::run($request, fn () => ['id' => $this->questions->ask($request->user(), $type, $id, $body)]));
    }

    public function destroyQuestion(Request $request)
    {
        $this->questions->delete($request->user(), (int) $request->route('id'));

        return response()->noContent();
    }

    /** The address also carries the language, so the parts are read by name. */
    private function subject(Request $request): array
    {
        return [(string) $request->route('type'), (int) $request->route('id')];
    }

    private function item(string $type, int $id, ?array $label, array $names, string $locale): array
    {
        $text = $label[$locale] ?? $label['fa'] ?? [];
        $found = $names["$type:$id"] ?? null;

        return [
            'type' => $type, 'item' => $id,
            'name' => $found['name'] ?? $text['name'] ?? '', 'slug' => $found['slug'] ?? null,
            'image' => $label['image'] ?? null, 'color' => $text['color'] ?? null, 'size' => $text['size'] ?? null,
        ];
    }

    private function review(object $row, array $names, string $locale): array
    {
        return $this->item($row->subject_type, (int) $row->subject_id, json_decode($row->label, true), $names, $locale) + [
            'id' => (int) $row->id, 'rating' => (int) $row->rating, 'body' => $row->body,
            'images' => json_decode($row->images, true), 'status' => $row->status, 'reason' => $row->reason,
            'version' => (int) $row->version, 'published' => $row->published !== null,
            'can_delete' => $row->status === 'pending' && $row->published === null,
            'date' => $this->time($row->submitted_at),
        ];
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
