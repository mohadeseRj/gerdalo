<?php

namespace Modules\Catalog\Services\Feedback;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/** Questions of signed-in users, published with the shop's answer (F-147, F-323). */
final class ProductQuestions
{
    public function ask(User $user, string $type, int $id, string $body): int
    {
        abort_unless(Subjects::isPublic($type, $id), 404);
        $question = DB::table('catalog_questions')->insertGetId([
            'user_id' => $user->id, 'subject_type' => $type, 'subject_id' => $id, 'body' => $body,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        NoticePublisher::admins('admin_question');

        return $question;
    }

    /** An unanswered question only. */
    public function delete(User $user, int $question): void
    {
        DB::transaction(function () use ($user, $question) {
            $row = DB::table('catalog_questions')->where('id', $question)->where('user_id', $user->id)->lockForUpdate()->first();
            abort_unless($row, 404);
            abort_unless($row->status === 'pending', 409, 'conflict');
            DB::table('catalog_questions')->where('id', $question)->delete();
        });
    }

    /** Publishes the question with an answer, or keeps it off the site with a reason. Only the first decision counts. */
    public function decide(User $admin, int $question, ?string $answer, ?string $reason): void
    {
        DB::transaction(function () use ($admin, $question, $answer, $reason) {
            $row = DB::table('catalog_questions')->where('id', $question)->lockForUpdate()->first();
            abort_unless($row, 404);
            abort_unless($row->status === 'pending', 409, 'conflict');
            DB::table('catalog_questions')->where('id', $question)->update([
                'status' => $answer === null ? 'hidden' : 'published', 'answer' => $answer,
                'reason' => $answer === null ? $reason : null, 'answered_at' => $answer === null ? null : now(),
                'decided_by' => $admin->id, 'reviewer_id' => null, 'opened_at' => null, 'updated_at' => now(),
            ]);
            $author = User::find($row->user_id);
            if ($answer !== null && $author) NoticePublisher::publish($author, 'question_answer');
        });
    }

    /** Newest first. $focus is a question linked from the account, shown even when it is further down. */
    public function list(string $type, int $id, int $limit, ?int $focus = null): array
    {
        $query = DB::table('catalog_questions')->where(['subject_type' => $type, 'subject_id' => $id, 'status' => 'published']);
        $total = (clone $query)->count();
        if ($focus && ($found = (clone $query)->where('id', $focus)->first(['id', 'created_at']))) {
            $position = (clone $query)->where(fn ($q) => $q->where('created_at', '>', $found->created_at)
                ->orWhere(fn ($same) => $same->where('created_at', $found->created_at)->where('id', '>=', $found->id)))->count();
            $limit = max($limit, $position);
        }

        return ['total' => $total, 'data' => $this->present($query->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get())];
    }

    private function present(Collection $rows): Collection
    {
        return $rows->map(fn ($row) => [
            'id' => (int) $row->id, 'body' => $row->body, 'answer' => $row->answer,
            'date' => \Illuminate\Support\Carbon::parse($row->created_at, config('app.timezone'))->toIso8601String(),
        ])->values();
    }
}
