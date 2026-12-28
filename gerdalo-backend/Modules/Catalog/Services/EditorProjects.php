<?php

namespace Modules\Catalog\Services;

use App\Exceptions\CodedError;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

final class EditorProjects
{
    public static function disk()
    {
        return Storage::disk('catalog_print_files');
    }

    public static function folder(string $id): string
    {
        return "projects/$id";
    }

    public static function capacity(User $user): void
    {
        User::lockForUpdate()->findOrFail($user->id);
        // Kept designs have no deadline, so they never take one of the draft places.
        throw_if(DB::table('editor_projects')->where('user_id', $user->id)
            ->where('expires_at', '>', now())->count() >= 5, CodedError::class, 'capacity');
    }

    public static function renew(object $project, array $values): void
    {
        self::cancelNotice($project);
        DB::table('editor_projects')->where('id', $project->id)->update($values + [
            'expires_at' => $project->kept_at ? null : now()->addDays(5), 'updated_at' => now(), 'notice_id' => null,
        ]);
    }

    private static function cancelNotice(object $project): void
    {
        if ($project->notice_id) DB::table('notifications')->where('id', $project->notice_id)->delete();
    }

    public static function remove(object $project): void
    {
        self::cancelNotice($project);
        DB::table('editor_projects')->where('id', $project->id)->delete();
        DB::afterCommit(fn () => self::disk()->deleteDirectory(self::folder($project->id)));
    }

    public static function expire(): void
    {
        $due = DB::table('editor_projects')->where(fn ($q) => $q->where('expires_at', '<=', now())
            ->orWhere(fn ($warn) => $warn->where('expires_at', '<=', now()->addDay())
                ->whereNotNull('user_id')->whereNull('notice_id')))->pluck('id');
        foreach ($due as $id) {
            DB::transaction(function () use ($id) {
                $project = DB::table('editor_projects')->lockForUpdate()->find($id);
                if (!$project) return;
                if ($project->expires_at <= now()) {
                    self::remove($project);
                } elseif ($project->user_id && !$project->notice_id && $project->expires_at <= now()->addDay()) {
                    $owner = User::find($project->user_id);
                    if (!$owner) return;
                    $notice = NoticePublisher::publish($owner, 'draft_expiring', ['draft' => $id]);
                    if ($notice) DB::table('editor_projects')->where('id', $id)->update(['notice_id' => $notice]);
                }
            });
        }
    }
}
