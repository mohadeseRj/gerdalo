<?php

namespace Modules\Catalog\Services\Feedback;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Exceptions\DecoderException;
use Intervention\Image\ImageManager;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/**
 * Reviews of buyers who received the item: one for each, shown after approval (F-145, F-146, F-322).
 * The version on the site stays until the reviewer approves a newer one.
 */
final class BuyerReviews
{
    public const MAX_IMAGES = 5;

    public static function disk()
    {
        return Storage::disk('review_images');
    }

    public static function path(int $review, string $image): string
    {
        return "reviews/$review/$image.webp";
    }

    /**
     * What this buyer received, newest first: one row for each thing that can be reviewed.
     * A ready product is reviewed as itself; an item designed by the buyer or for them as its raw model.
     */
    public static function received(int $userId): Collection
    {
        return DB::table('order_lines as l')->join('orders as o', 'o.id', 'l.order_id')
            ->join('catalog_variants as source', 'source.id', 'l.source_variant_id')
            ->where('o.user_id', $userId)->whereNotNull('o.delivered_at')
            ->orderByDesc('o.delivered_at')->orderByDesc('l.id')
            ->get(['l.order_id', 'l.product_id', 'l.label', 'source.product_model_id as model'])
            ->map(fn ($line) => (object) [
                'subject_type' => $line->product_id ? 'ready' : 'raw',
                'subject_id' => (int) ($line->product_id ?: $line->model),
                'order' => (int) $line->order_id,
                'label' => json_decode($line->label, true),
            ])
            ->unique(fn ($row) => $row->subject_type.':'.$row->subject_id)->values();
    }

    /**
     * @param array{rating: int, body: ?string, version: int, keep: list<string>} $input
     * @param list<UploadedFile> $files
     */
    public function submit(User $user, string $type, int $id, array $input, array $files): int
    {
        $pictures = array_map($this->encode(...), $files);
        $written = [];
        try {
            return DB::transaction(function () use ($user, $type, $id, $input, $pictures, &$written) {
                // Two requests of one buyer run one after the other.
                User::lockForUpdate()->findOrFail($user->id);
                $row = DB::table('catalog_reviews')->where(['user_id' => $user->id, 'subject_type' => $type, 'subject_id' => $id])
                    ->lockForUpdate()->first();
                // The form was filled for another version, for example it was sent twice or edited in another tab.
                abort_if((int) ($row->version ?? 0) !== $input['version'], 409, 'conflict');
                $bought = null;
                if (!$row) {
                    $bought = self::received($user->id)->first(fn ($item) => $item->subject_type === $type && $item->subject_id === $id);
                    abort_unless($bought, 403, 'not_received');
                }
                $current = $row ? json_decode($row->images, true) : [];
                $keep = array_values(array_intersect($current, $input['keep']));
                if (count($keep) + count($pictures) > self::MAX_IMAGES) {
                    throw ValidationException::withMessages(['images' => 'five']);
                }
                $values = [
                    'rating' => $input['rating'], 'body' => $input['body'], 'status' => 'pending', 'reason' => null,
                    'submitted_at' => now(), 'updated_at' => now(), 'version' => $input['version'] + 1,
                    'reviewer_id' => null, 'opened_at' => null,
                ];
                $review = $row->id ?? DB::table('catalog_reviews')->insertGetId($values + [
                    'user_id' => $user->id, 'subject_type' => $type, 'subject_id' => $id,
                    'label' => json_encode($bought->label, JSON_THROW_ON_ERROR), 'images' => '[]', 'created_at' => now(),
                ]);
                foreach ($pictures as $bytes) {
                    $image = (string) Str::uuid();
                    self::disk()->put(self::path($review, $image), $bytes);
                    $written[] = self::path($review, $image);
                    $keep[] = $image;
                }
                DB::table('catalog_reviews')->where('id', $review)->update($values + ['images' => json_encode($keep)]);
                $published = json_decode($row->published ?? 'null', true)['images'] ?? [];
                $dropped = array_diff($current, $keep, $published);
                DB::afterCommit(fn () => self::disk()->delete(array_map(fn ($image) => self::path($review, $image), array_values($dropped))));
                NoticePublisher::admins('admin_review');

                return $review;
            });
        } catch (\Throwable $error) {
            if ($written) self::disk()->delete($written);
            throw $error;
        }
    }

    /** Only a review that was never published and is still waiting (F-322). */
    public function delete(User $user, int $review): void
    {
        DB::transaction(function () use ($user, $review) {
            $row = DB::table('catalog_reviews')->where('id', $review)->where('user_id', $user->id)->lockForUpdate()->first();
            abort_unless($row, 404);
            abort_unless($row->status === 'pending' && $row->published === null, 409, 'conflict');
            DB::table('catalog_reviews')->where('id', $review)->delete();
            DB::afterCommit(fn () => self::disk()->deleteDirectory("reviews/$review"));
        });
    }

    /**
     * The reviewer approves the version they read, keeping chosen pictures off the site, or refuses it with a reason.
     *
     * @param list<string> $hidden
     */
    public function decide(User $admin, int $review, int $version, bool $approve, array $hidden = [], ?string $reason = null): void
    {
        DB::transaction(function () use ($admin, $review, $version, $approve, $hidden, $reason) {
            $row = DB::table('catalog_reviews')->where('id', $review)->lockForUpdate()->first();
            abort_unless($row, 404);
            abort_unless($row->status === 'pending' && (int) $row->version === $version, 409, 'conflict');
            $values = [
                'status' => $approve ? 'published' : 'rejected', 'reason' => $approve ? null : $reason,
                'reviewer_id' => null, 'opened_at' => null, 'decided_by' => $admin->id, 'updated_at' => now(),
                'version' => $version + 1,
            ];
            if ($approve) {
                $images = json_decode($row->images, true);
                $hidden = array_values(array_intersect($images, $hidden));
                $visible = array_values(array_diff($images, $hidden));
                $values += [
                    'hidden' => json_encode($hidden),
                    'published' => json_encode(['rating' => (int) $row->rating, 'body' => $row->body, 'images' => $visible], JSON_THROW_ON_ERROR),
                    'published_rating' => $row->rating, 'published_images' => $visible !== [],
                    'published_at' => $row->published_at ?? now(),
                ];
                $before = json_decode($row->published ?? 'null', true)['images'] ?? [];
                $dropped = array_diff($before, $images);
                DB::afterCommit(fn () => self::disk()->delete(array_map(fn ($image) => self::path($review, $image), array_values($dropped))));
            }
            DB::table('catalog_reviews')->where('id', $review)->update($values);
            $author = User::find($row->user_id);
            if ($author) NoticePublisher::publish($author, 'comment_result', [
                'status' => $approve ? ['fa' => 'منتشر شد', 'en' => 'published'] : ['fa' => 'رد شد', 'en' => 'rejected'],
            ]);
        });
    }

    /** Average, count and share of each star of the published versions, with the buyers' pictures. */
    public function summary(string $type, int $id, string $locale): array
    {
        $published = fn () => DB::table('catalog_reviews')->where(['subject_type' => $type, 'subject_id' => $id])
            ->whereNotNull('published_rating');
        $counts = $published()->groupBy('published_rating')->selectRaw('published_rating, COUNT(*) AS total')
            ->pluck('total', 'published_rating');
        $count = (int) $counts->sum();
        $sum = $counts->map(fn ($total, $stars) => $total * $stars)->sum();

        return [
            'count' => $count,
            'average' => $count ? round($sum / $count, 1) : null,
            'stars' => array_map(fn ($stars) => ['stars' => $stars, 'count' => (int) ($counts[$stars] ?? 0),
                'percent' => $count ? (int) round(($counts[$stars] ?? 0) * 100 / $count) : 0], [5, 4, 3, 2, 1]),
            'photos' => $this->present($published()->where('published_images', true)->orderByDesc('published_at')->orderByDesc('id')
                ->limit(20)->get(), $locale)->flatMap(fn ($review) => array_map(fn ($url) => ['url' => $url, 'review' => $review], $review['images']))
                ->values(),
        ];
    }

    public function list(string $type, int $id, string $locale, string $sort, bool $photos, int $limit): array
    {
        $query = DB::table('catalog_reviews')->where(['subject_type' => $type, 'subject_id' => $id])->whereNotNull('published_rating');
        if ($photos) $query->where('published_images', true);
        $total = (clone $query)->count();
        if ($sort === 'highest') $query->orderByDesc('published_rating');
        if ($sort === 'lowest') $query->orderBy('published_rating');

        return ['total' => $total, 'data' => $this->present($query->orderByDesc('published_at')->orderByDesc('id')->limit($limit)->get(), $locale)];
    }

    /** The public version of each review: a display name, never the phone number. */
    private function present(Collection $rows, string $locale): Collection
    {
        $authors = DB::table('users')->whereIn('id', $rows->pluck('user_id'))->get(['id', 'first_name', 'last_name'])->keyBy('id');

        return $rows->map(function ($row) use ($authors, $locale) {
            $published = json_decode($row->published, true);
            $label = json_decode($row->label, true);
            $label = $label[$locale] ?? $label['fa'] ?? [];
            $author = $authors->get($row->user_id);

            return [
                'id' => (int) $row->id,
                'name' => Subjects::displayName($author?->first_name, $author?->last_name, $locale),
                'date' => \Illuminate\Support\Carbon::parse($row->published_at, config('app.timezone'))->toIso8601String(),
                'rating' => (int) $published['rating'],
                'color' => $label['color'] ?? null, 'size' => $label['size'] ?? null,
                'body' => $published['body'],
                'images' => array_map(fn ($image) => "/api/v1/review-images/{$row->id}/$image", $published['images']),
            ];
        })->values();
    }

    /** Turns any accepted picture into a small one without the camera's hidden data. */
    private function encode(UploadedFile $file): string
    {
        try {
            return (string) (new ImageManager(new Driver()))->read($file->getRealPath())->scaleDown(1600, 1600)->toWebp(82);
        } catch (DecoderException) {
            throw ValidationException::withMessages(['images' => 'invalid']);
        }
    }
}
