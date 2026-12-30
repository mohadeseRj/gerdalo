<?php

namespace Modules\Catalog\Services\Orders;

use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\EditorProjects;
use Modules\Log\Services\LogService;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Policies\DesignerPanelPolicy;
use Modules\Users\Services\Money\Earnings;
use Modules\Users\Support\DesignerAccess;

/**
 * Custom design from coordination to approval (F-286 to F-289, F-354 to F-357, F-387). The order row
 * is locked first in every change, so a designer, two colleagues and the clock never cross each other.
 */
final class DesignJobs
{
    /** Order statuses in which the design of an order can still move. */
    public const OPEN = ['paid', 'processing', 'needs_revision'];

    /** Assignment statuses of a designer who still has the job. */
    private const HELD = ['new', 'accepted'];

    public function __construct(private readonly OrderArtwork $artwork) {}

    /** @return array<string, list<object>> the pack lines of an order, by pack */
    public static function packLines(int $order): array
    {
        $packs = [];
        foreach (DB::table('order_lines')->where('order_id', $order)->whereNotNull('pack_id')->orderBy('id')->get() as $line) {
            $key = json_decode($line->pricing, true)['pack']['key'] ?? null;
            if ($key) $packs[$key][] = $line;
        }

        return $packs;
    }

    /** Printing waits until every pack is approved, or given up with other goods left to print (F-387). */
    public static function waits(int $order): bool
    {
        $packs = array_keys(self::packLines($order));
        if (!$packs) return false;
        $states = DB::table('design_jobs')->where('order_id', $order)->pluck('state', 'pack_key');
        foreach ($packs as $key) {
            if (!in_array($states[$key] ?? null, ['approved', 'dropped'], true)) return true;
        }
        $printable = collect($states)->contains('approved')
            || DB::table('order_lines')->where('order_id', $order)->whereNull('pack_id')->exists();

        return !$printable;
    }

    /** Makes the missing jobs of an order; one per pack. */
    public function ensure(int $order): void
    {
        foreach (self::packLines($order) as $key => $lines) {
            DB::table('design_jobs')->insertOrIgnore([
                'order_id' => $order, 'pack_key' => $key, 'model_id' => (int) explode(':', $key)[0],
                'places' => '[]', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    /** @return list<array{index: int, name: string, width_mm: float, height_mm: float}> print areas of a model */
    public static function areas(int $model): array
    {
        return DB::table('catalog_model_print_areas')->where('product_model_id', $model)->orderBy('position')->get()
            ->values()->map(fn ($area, $index) => [
                'index' => $index, 'name' => $area->name,
                'safe_margin_mm' => (float) $area->safe_margin_mm, 'width_mm' => (float) $area->width_mm, 'height_mm' => (float) $area->height_mm,
            ])->all();
    }

    /** The team writes the contact details itself after calling the buyer (F-387). */
    public function contact(int $order, User $actor, array $contact): void
    {
        $this->locked($order, function (Order $row) use ($actor, $contact) {
            $first = $row->design_stage === DesignRequests::CONTACT;
            $row->forceFill(['design_contact' => Crypt::encryptString(json_encode($contact, JSON_THROW_ON_ERROR))]);
            if ($first) $row->design_stage = DesignRequests::COORDINATION;
            $row->save();
            $this->history($row, $actor, 'design_contact');
        });
    }

    /** Result of the call, what has to be designed and where it is printed. */
    public function brief(int $order, int $job, User $actor, int $revision, array $data): void
    {
        $this->change($order, $job, $revision, ['coordination', 'assigned', 'designing', 'changes'], function (Order $row, object $item) use ($actor, $data) {
            $areas = array_column(self::areas($item->model_id), 'index');
            $places = array_values(array_unique(array_map('intval', $data['places'])));
            sort($places);
            if (array_diff($places, $areas)) throw ValidationException::withMessages(['places' => 'محل چاپ پیدا نشد.']);
            $held = $this->held($item->id);
            if ($held && (!$places || !filled($data['brief'] ?? null))) {
                throw ValidationException::withMessages(['brief' => 'کار ارجاع شده است؛ توضیح و محل چاپ خالی نمی‌ماند.']);
            }
            $this->private($row, $data['brief'] ?? null, 'brief');
            $this->save($item, [
                'contact_result' => $data['contact_result'] ?? null, 'brief' => $data['brief'] ?? null,
                'places' => json_encode($places),
            ]);
            $this->history($row, $actor, 'design_brief', $this->name($item));
        });
    }

    public static function openFor(int $designer)
    {
        return DB::table('design_assignments as a')->join('design_jobs as j', 'j.id', 'a.job_id')
            ->join('orders as o', 'o.id', 'j.order_id')->where('a.designer_id', $designer)
            ->whereIn('a.status', self::HELD)->whereIn('o.status', self::OPEN)
            ->whereIn('j.state', ['assigned', 'designing', 'review', 'changes'])
            ->orderBy('j.order_id')->orderBy('j.id');
    }

    public function transferOpen(User $designer, User $actor, ?int $replacement): void
    {
        $jobs = self::openFor($designer->id)->lockForUpdate()->get([
            'j.id', 'j.order_id', 'j.revision', 'a.deadline', 'a.fee_toman',
        ]);
        if ($jobs->isEmpty()) return;
        abort_unless($replacement && $replacement !== $designer->id, 422, 'برای کارهای باز یک طراح جایگزین انتخاب کنید.');
        abort_unless($actor->can('panel.custom_orders.update'), 403);
        foreach ($jobs as $job) {
            $this->assign($job->order_id, $job->id, $actor, $job->revision, [
                'designer_id' => $replacement, 'fee_toman' => $job->fee_toman,
                'deadline' => max(Carbon::parse($job->deadline), now()->addDay()),
                'reason' => 'توقف دسترسی طراح',
            ]);
        }
    }

    /** Refers a job to a designer, the first time or instead of another one (F-356, F-387). */
    public function assign(int $order, int $job, User $actor, int $revision, array $data): void
    {
        $this->change($order, $job, $revision, ['coordination', 'assigned', 'designing', 'review', 'changes'], function (Order $row, object $item) use ($actor, $data) {
            if (!$row->design_contact) {
                throw ValidationException::withMessages(['designer_id' => 'ابتدا اطلاعات تماس و نتیجهٔ هماهنگی را ثبت کنید.']);
            }
            if (!filled($item->brief) || !json_decode($item->places, true)) {
                throw ValidationException::withMessages(['designer_id' => 'ابتدا توضیح طرح و محل چاپ را ذخیره کنید.']);
            }
            $designer = User::query()->designers()->lockForUpdate()->find($data['designer_id']);
            if (!$designer || !$designer->accepts_custom_work || !DesignerPanelPolicy::access($designer)) {
                throw ValidationException::withMessages(['designer_id' => 'این طراح کار اختصاصی نمی‌پذیرد یا دسترسی طراحی ندارد.']);
            }
            $deadline = Carbon::parse($data['deadline'])->setTimezone(config('app.timezone'));
            if ($deadline->lte(now())) throw ValidationException::withMessages(['deadline' => 'مهلت تحویل باید در آینده باشد.']);
            $last = DB::table('design_assignments')->where('job_id', $item->id)->orderByDesc('id')->first();
            $moved = $last && (int) $last->designer_id !== $designer->id;
            if ($last && in_array($last->status, self::HELD, true) && !$moved) {
                throw ValidationException::withMessages(['designer_id' => 'کار همین حالا دست این طراح است.']);
            }
            $reason = trim((string) ($data['reason'] ?? '')) ?: null;
            if ($moved && !$reason) throw ValidationException::withMessages(['reason' => 'برای واگذاری به طراح دیگر، دلیل را بنویسید.']);
            // Once somebody else has worked on it, the site counts no fee for either of them (F-356).
            $outside = $item->settled_outside || DB::table('design_assignments')->where('job_id', $item->id)
                ->where('designer_id', '!=', $designer->id)->whereNotNull('accepted_at')->exists();
            if (!$outside && ($data['fee_toman'] ?? null) === null) {
                throw ValidationException::withMessages(['fee_toman' => 'دستمزد را وارد کنید.']);
            }
            $this->endHeld($item->id, 'reassigned', $reason);
            $hours = max(1, (int) MarketplaceSettings::read()['values']['response_hours']);
            DB::table('design_assignments')->insert([
                'job_id' => $item->id, 'designer_id' => $designer->id, 'fee_toman' => $outside ? null : (int) $data['fee_toman'],
                'deadline' => $deadline, 'answer_due' => min($deadline, now()->addHours($hours)), 'status' => 'new',
                'reason' => null, 'created_at' => now(),
            ]);
            $this->save($item, ['state' => 'assigned', 'settled_outside' => $outside]);
            $this->history($row, $actor, $moved ? 'design_reassign' : 'design_assign',
                $this->name($item).' ← '.trim($designer->first_name.' '.$designer->last_name).($moved ? "، $reason" : ''));
            LogService::audit($actor, 'custom_orders', 'design.assign', ['job' => $item->id, 'designer' => $designer->id], 'order', $row->id);
            $this->notify($designer->id, 'custom_new', ['job' => $item->id]);
        });
    }

    /** The team asks for a new version; both approvals of the current one are gone. */
    public function changes(int $order, int $job, User $actor, int $revision, string $comment, ?string $deadline): void
    {
        $this->change($order, $job, $revision, ['review', 'approved'], function (Order $row, object $item) use ($actor, $comment, $deadline) {
            $this->private($row, $comment, 'comment');
            $assignment = DB::table('design_assignments')->where('job_id', $item->id)->orderByDesc('id')->first();
            $version = $this->latest($item->id);
            if (!$assignment || !$version || !in_array($assignment->status, ['accepted', 'approved'], true)) {
                throw new OrderConflict($item->state);
            }
            $next = $deadline ? Carbon::parse($deadline)->setTimezone(config('app.timezone')) : Carbon::parse($assignment->deadline, config('app.timezone'));
            if ($next->lte(now())) throw ValidationException::withMessages(['deadline' => 'مهلت تازه‌ای در آینده تعیین کنید.']);
            DB::table('design_job_versions')->where('id', $version->id)->update([
                'comment' => $comment, 'client_ok_at' => null, 'client_ok_by' => null, 'print_ok_at' => null, 'print_ok_by' => null,
            ]);
            DB::table('design_assignments')->where('id', $assignment->id)->update([
                'status' => 'accepted', 'approved_at' => null, 'deadline' => $next, 'reminded_at' => null,
            ]);
            $this->unprint($row->id, $item->pack_key);
            $this->save($item, ['state' => 'changes', 'approved_version_id' => null]);
            $this->history($row, $actor, 'design_changes', $this->name($item)." (نسخهٔ $version->number): $comment");
            $this->notify($assignment->designer_id, 'custom_change', ['job' => $item->id]);
        });
    }

    /**
     * "The buyer approved" and "fit for print" of one version (F-289). Only the latest version counts,
     * and the job is approved only when that same version has both.
     */
    public function approve(int $order, int $job, User $actor, int $revision, int $version, bool $client, bool $print): void
    {
        $this->change($order, $job, $revision, ['review', 'approved'], function (Order $row, object $item) use ($actor, $version, $client, $print) {
            $current = $this->latest($item->id);
            if (!$current || $current->id !== $version) throw new OrderConflict($item->state);
            $missing = array_diff(json_decode($item->places, true), array_column(json_decode($current->files, true)['places'], 'place'));
            if ($missing) throw ValidationException::withMessages(['version' => 'این نسخه فایل همهٔ محل‌های چاپ را ندارد.']);
            $name = trim($actor->first_name.' '.$actor->last_name) ?: $actor->email;
            $values = [];
            foreach (['client' => $client, 'print' => $print] as $key => $on) {
                if ($on === ($current->{$key.'_ok_at'} !== null)) continue;
                $values += [$key.'_ok_at' => $on ? now() : null, $key.'_ok_by' => $on ? $name : null];
                $this->history($row, $actor, $on ? "design_{$key}_ok" : "design_{$key}_undo", $this->name($item)." (نسخهٔ $current->number)");
            }
            if (!$values) return;
            DB::table('design_job_versions')->where('id', $current->id)->update($values);
            $approved = $client && $print;
            DB::table('design_assignments')->where('id', $current->assignment_id)->whereIn('status', ['accepted', 'approved'])
                ->update(['status' => $approved ? 'approved' : 'accepted', 'approved_at' => $approved ? now() : null]);
            $this->save($item, ['state' => $approved ? 'approved' : 'review', 'approved_version_id' => $approved ? $current->id : null]);
            if ($approved) $this->artwork->designed($row->id, self::packLines($row->id)[$item->pack_key] ?? [], $current);
            else $this->unprint($row->id, $item->pack_key);
            LogService::audit($actor, 'custom_orders', 'design.approval', ['job' => $item->id, 'version' => $current->number,
                'client' => $client, 'print' => $print], 'order', $row->id);
        });
    }

    /** A part that cannot be done: the rest of the order goes on; nothing is refunded by itself (F-387). */
    public function drop(int $order, int $job, User $actor, int $revision, string $reason): void
    {
        $this->change($order, $job, $revision, ['coordination', 'assigned', 'designing', 'review', 'changes', 'approved'], function (Order $row, object $item) use ($actor, $reason) {
            $others = DB::table('design_jobs')->where('order_id', $row->id)->where('id', '!=', $item->id)->where('state', '!=', 'dropped')->exists()
                || DB::table('order_lines')->where('order_id', $row->id)->whereNull('pack_id')->exists();
            if (!$others) {
                throw ValidationException::withMessages(['reason' => 'این تنها کالای سفارش است؛ برای ناتوانی کامل، مدیرکل سفارش را لغو می‌کند.']);
            }
            $this->endHeld($item->id, 'closed', $reason);
            $this->unprint($row->id, $item->pack_key);
            $this->save($item, ['state' => 'dropped', 'dropped_reason' => $reason, 'approved_version_id' => null]);
            $this->history($row, $actor, 'design_drop', $this->name($item)."، $reason");
            LogService::audit($actor, 'custom_orders', 'design.drop', ['job' => $item->id], 'order', $row->id);
        });
    }

    public function restore(int $order, int $job, User $actor, int $revision): void
    {
        $this->change($order, $job, $revision, ['dropped'], function (Order $row, object $item) use ($actor) {
            $this->save($item, ['state' => 'coordination', 'dropped_reason' => null]);
            $this->history($row, $actor, 'design_restore', $this->name($item));
        });
    }

    public function answer(int $order, int $job, User $actor, int $question, string $answer): void
    {
        $this->locked($order, function (Order $row) use ($actor, $job, $question, $answer) {
            $item = $this->job($row->id, $job);
            $this->private($row, $answer, 'answer');
            $found = DB::table('design_job_questions')->where('job_id', $item->id)->where('id', $question)->lockForUpdate()->first();
            if (!$found) throw new CartError('missing', 404);
            if ($found->answer !== null) throw new OrderConflict($item->state);
            DB::table('design_job_questions')->where('id', $found->id)->update([
                'answer' => $answer, 'answered_by' => trim($actor->first_name.' '.$actor->last_name) ?: $actor->email, 'answered_at' => now(),
            ]);
            $designer = DB::table('design_assignments')->where('id', $found->assignment_id)->value('designer_id');
            $this->notify((int) $designer, 'custom_answer', ['job' => $item->id]);
        });
    }

    public function accept(int $job, User $designer): void
    {
        $this->mine($job, $designer, function (Order $row, object $item, object $assignment) {
            if ($assignment->status === 'accepted') return;
            if ($assignment->status !== 'new' || $this->past($assignment->answer_due)) throw new OrderConflict($assignment->status);
            DB::table('design_assignments')->where('id', $assignment->id)->update(['status' => 'accepted', 'accepted_at' => now()]);
            $this->save($item, ['state' => 'designing']);
            $this->history($row, null, 'design_accept', $this->name($item));
        });
    }

    public function reject(int $job, User $designer, ?string $reason): void
    {
        $this->mine($job, $designer, function (Order $row, object $item, object $assignment) use ($reason) {
            if ($assignment->status === 'rejected') return;
            if ($assignment->status !== 'new') throw new OrderConflict($assignment->status);
            $this->endHeld($item->id, 'rejected', $reason);
            $this->save($item, ['state' => 'coordination']);
            $this->history($row, null, 'design_reject', $this->name($item).($reason ? "، $reason" : ''));
            $this->tellTeam('admin_custom', $row->id);
        });
    }

    /**
     * One numbered version: a preview and a final file for every print place (F-356).
     *
     * @param array<int, UploadedFile> $files by print place
     */
    public function submit(int $job, User $designer, UploadedFile $preview, array $files, ?string $note, bool $acceptLow): void
    {
        $item = DB::table('design_jobs')->where('id', $job)->first();
        if (!$item) throw new CartError('missing', 404);
        $this->assignmentOf($item, $designer);
        $places = json_decode($item->places, true);
        $areas = self::areas($item->model_id);
        if (array_diff($places, array_keys($files)) || array_diff(array_keys($files), $places)) {
            throw ValidationException::withMessages(['files' => 'files']);
        }
        $disk = EditorProjects::disk();
        $folder = 'design-jobs/'.$item->id.'/'.Str::uuid();
        try {
            $stored = ['places' => []];
            $low = [];
            foreach ($places as $place) {
                $area = $areas[$place] ?? throw ValidationException::withMessages(['files' => 'files']);
                $file = DesignImages::read($files[$place], "files.$place");
                // The file is laid whole inside the print area; this is the resolution it then has.
                $ppi = (int) floor(max($file['width'] / ($area['width_mm'] / 25.4), $file['height'] / ($area['height_mm'] / 25.4)));
                $values = MarketplaceSettings::read()['values'];
                if ($ppi < (int) $values['minimum_ppi']) throw ValidationException::withMessages(["files.$place" => 'ppi']);
                if ($ppi < (int) $values['warning_ppi']) $low[] = $place;
                $path = "$folder/$place.png";
                $disk->put($path, DesignImages::png($file));
                $scale = min($area['width_mm'] / $file['width'], $area['height_mm'] / $file['height']) / 10;
                $stored['places'][] = [
                    'place' => $place, 'name' => $area['name'], 'file' => $path, 'ppi' => $ppi, 'hash' => $file['hash'],
                    'width_cm' => $area['width_mm'] / 10, 'height_cm' => $area['height_mm'] / 10,
                    'layer' => ['x_cm' => $area['width_mm'] / 20, 'y_cm' => $area['height_mm'] / 20,
                        'width_cm' => $file['width'] * $scale, 'height_cm' => $file['height'] * $scale, 'angle' => 0],
                ];
            }
            if ($low && !$acceptLow) throw new CartError('low_quality', 422, ['places' => $low]);
            $shown = DesignImages::read($preview, 'preview');
            $stored['preview'] = "$folder/preview.png";
            $stored['preview_hash'] = $shown['hash'];
            $disk->put($stored['preview'], DesignImages::png($shown));

            $this->mine($job, $designer, function (Order $row, object $current, object $assignment) use ($stored, $note, $places) {
                if ($assignment->status !== 'accepted' || !in_array($current->state, ['designing', 'changes'], true)
                    || $this->past($assignment->deadline)) throw new OrderConflict($current->state);
                if (json_decode($current->places, true) !== $places) throw new OrderConflict($current->state);
                $this->private($row, $note, 'note');
                $number = (int) DB::table('design_job_versions')->where('job_id', $current->id)->max('number') + 1;
                DB::table('design_job_versions')->insert([
                    'job_id' => $current->id, 'assignment_id' => $assignment->id, 'number' => $number, 'note' => $note,
                    'files' => json_encode($stored, JSON_THROW_ON_ERROR), 'created_at' => now(),
                ]);
                $this->save($current, ['state' => 'review', 'approved_version_id' => null]);
                $this->history($row, null, 'design_version', $this->name($current)." (نسخهٔ $number)");
                $this->tellTeam('admin_custom', $row->id);
            });
        } catch (\Throwable $error) {
            $disk->deleteDirectory($folder);
            throw $error;
        }
    }

    public function ask(int $job, User $designer, string $question): void
    {
        $this->mine($job, $designer, function (Order $row, object $item, object $assignment) use ($question) {
            if (!in_array($assignment->status, self::HELD, true)) throw new OrderConflict($assignment->status);
            // A double click asks once.
            if (DB::table('design_job_questions')->where('assignment_id', $assignment->id)->where('question', $question)
                ->whereNull('answer')->exists()) return;
            DB::table('design_job_questions')->insert([
                'job_id' => $item->id, 'assignment_id' => $assignment->id, 'question' => $question, 'created_at' => now(),
            ]);
            $this->tellTeam('admin_custom', $row->id);
        });
    }

    /** A cancelled order leaves no work behind. */
    public static function close(int $order): void
    {
        $jobs = DB::table('design_jobs')->where('order_id', $order)->pluck('id');
        DB::table('design_assignments')->whereIn('job_id', $jobs)->whereIn('status', self::HELD)
            ->update(['status' => 'closed', 'ended_at' => now()]);
    }

    /** Unanswered and late jobs go back to the team; designers are reminded a day before (F-356, F-387). */
    public function sweep(?int $order = null): void
    {
        $due = fn () => DB::table('design_assignments as a')->join('design_jobs as j', 'j.id', 'a.job_id')
            ->join('orders as o', 'o.id', 'j.order_id')->whereIn('o.status', self::OPEN)
            ->when($order, fn ($q) => $q->where('j.order_id', $order))->limit(100);
        $ended = $due()->where(fn ($q) => $q
            ->where(fn ($n) => $n->where('a.status', 'new')->where('a.answer_due', '<=', now()))
            ->orWhere(fn ($l) => $l->where('a.status', 'accepted')->where('a.deadline', '<=', now())->whereIn('j.state', ['designing', 'changes'])))
            ->get(['a.id', 'j.order_id']);
        foreach ($ended as $found) {
            rescue(fn () => $this->locked($found->order_id, function (Order $row) use ($found) {
                $assignment = DB::table('design_assignments')->where('id', $found->id)->lockForUpdate()->first();
                $item = $this->job($row->id, $assignment->job_id);
                $unanswered = $assignment->status === 'new' && $this->past($assignment->answer_due);
                $late = $assignment->status === 'accepted' && $this->past($assignment->deadline) && in_array($item->state, ['designing', 'changes'], true);
                if (!$unanswered && !$late) return;
                $this->endHeld($item->id, 'expired', null);
                $this->save($item, ['state' => 'coordination']);
                $this->history($row, null, $unanswered ? 'design_unanswered' : 'design_late', $this->name($item));
                $this->tellTeam('admin_custom_overdue', $row->id);
            }));
        }
        $soon = $due()->whereIn('a.status', self::HELD)->whereNull('a.reminded_at')->where('a.deadline', '>', now())
            ->where('a.deadline', '<=', now()->addDay())->whereIn('j.state', ['assigned', 'designing', 'changes'])
            ->get(['a.id', 'a.designer_id', 'a.job_id']);
        foreach ($soon as $found) {
            // Marked first, so two runs send one reminder.
            if (DB::table('design_assignments')->where('id', $found->id)->whereNull('reminded_at')->update(['reminded_at' => now()])) {
                $this->notify($found->designer_id, 'custom_deadline', ['job' => $found->job_id]);
            }
        }
    }

    /** The newest assignment of this designer; somebody else's job does not exist (F-364). */
    public function assignmentOf(object $item, User $designer): object
    {
        $found = DB::table('design_assignments')->where('job_id', $item->id)->where('designer_id', $designer->id)
            ->orderByDesc('id')->first();
        if (!$found) throw new CartError('missing', 404);

        return $found;
    }

    private function mine(int $job, User $designer, \Closure $change): void
    {
        $order = DB::table('design_jobs')->where('id', $job)->value('order_id');
        if (!$order) throw new CartError('missing', 404);
        $this->locked((int) $order, function (Order $row) use ($job, $designer, $change) {
            $item = $this->job($row->id, $job);
            $assignment = $this->assignmentOf($item, $designer);
            if (!in_array($row->status, self::OPEN, true)) throw new OrderConflict('closed');
            $change($row, $item, $assignment);
        });
    }

    private function change(int $order, int $job, int $revision, array $states, \Closure $change): void
    {
        $this->locked($order, function (Order $row) use ($job, $revision, $states, $change) {
            $item = $this->job($row->id, $job);
            if ((int) $item->revision !== $revision || !in_array($item->state, $states, true)) throw new OrderConflict($item->state);
            $change($row, $item);
        });
    }

    private function locked(int $order, \Closure $change): void
    {
        DB::transaction(function () use ($order, $change) {
            $row = Order::whereNotNull('quote')->lockForUpdate()->find($order);
            if (!$row || !$row->design_stage) throw new CartError('missing', 404);
            if (!in_array($row->status, self::OPEN, true)) throw new OrderConflict($row->status);
            $change($row);
            $this->stage($row);
            // Fees follow the job: pending from referral, free while a version is approved (F-356, F-357).
            app(Earnings::class)->sync($row->id);
        }, 5);
    }

    private function job(int $order, int $job): object
    {
        $item = DB::table('design_jobs')->where('order_id', $order)->where('id', $job)->lockForUpdate()->first();
        if (!$item) throw new CartError('missing', 404);

        return $item;
    }

    private function save(object $item, array $values): void
    {
        DB::table('design_jobs')->where('id', $item->id)->update($values + ['revision' => $item->revision + 1, 'updated_at' => now()]);
    }

    /** The one design step the buyer sees for the whole order (F-315). */
    private function stage(Order $order): void
    {
        if ($order->design_stage === DesignRequests::CONTACT) return;
        $states = DB::table('design_jobs')->where('order_id', $order->id)->where('state', '!=', 'dropped')->pluck('state');
        $next = match (true) {
            $states->contains('review') => DesignRequests::REVIEW,
            !self::waits($order->id) => DesignRequests::APPROVED,
            default => DesignRequests::COORDINATION,
        };
        if ($next === $order->design_stage) return;
        $order->forceFill(['design_stage' => $next])->save();
        $names = [
            DesignRequests::COORDINATION => ['fa' => 'هماهنگی و طراحی', 'en' => 'coordination and design'],
            DesignRequests::REVIEW => ['fa' => 'بررسی طرح اختصاصی', 'en' => 'in review'],
            DesignRequests::APPROVED => ['fa' => 'تأییدشده', 'en' => 'approved'],
        ];
        $this->notify($order->user_id, 'custom_stage', ['order' => $order->id, 'status' => $names[$next]]);
    }

    private function held(int $job): ?object
    {
        return DB::table('design_assignments')->where('job_id', $job)->whereIn('status', self::HELD)->first();
    }

    private function endHeld(int $job, string $status, ?string $reason): void
    {
        DB::table('design_assignments')->where('job_id', $job)->whereIn('status', [...self::HELD, 'approved'])
            ->update(['status' => $status, 'reason' => $reason, 'ended_at' => now()]);
    }

    private function latest(int $job): ?object
    {
        return DB::table('design_job_versions')->where('job_id', $job)->orderByDesc('number')->first();
    }

    private function unprint(int $order, string $pack): void
    {
        $ids = array_column(self::packLines($order)[$pack] ?? [], 'id');
        DB::table('order_lines')->whereIn('id', $ids)->update(['print_files' => null]);
    }

    private function past(string $at): bool
    {
        return Carbon::parse($at, config('app.timezone'))->lte(now());
    }

    /** No text a designer reads may carry a way to reach the buyer (F-355). */
    private function private(Order $order, ?string $text, string $field): void
    {
        if (!filled($text)) return;
        $plain = mb_strtolower(InputText::normalizeDigits($text));
        $digits = preg_replace('/[\s\-()+]/', '', $plain);
        $contact = DesignRequests::contact($order->design_contact);
        $phones = [$contact['phone'] ?? null, $order->snapshot['recipient']['phone'] ?? null,
            DB::table('users')->where('id', $order->user_id)->value('phone')];
        $found = collect($phones)->filter()->contains(fn ($phone) => str_contains($digits, substr(preg_replace('/\D/', '', (string) $phone), -10)));
        $handle = mb_strtolower(ltrim(trim((string) ($contact['handle'] ?? '')), '@'));
        if ($found || (mb_strlen($handle) >= 4 && str_contains($plain, $handle))) {
            throw ValidationException::withMessages([$field => 'شماره یا شناسهٔ مشتری را در متنی که طراح می‌بیند ننویسید.']);
        }
    }

    private function name(object $item): string
    {
        return 'کار '.$item->id;
    }

    private function history(Order $order, ?User $actor, string $type, ?string $body = null): void
    {
        DB::table('order_events')->insert([
            'order_id' => $order->id, 'actor_id' => $actor?->id,
            'actor_name' => $actor ? (trim($actor->first_name.' '.$actor->last_name) ?: $actor->email) : null,
            'type' => $type, 'body' => $body, 'created_at' => now(),
        ]);
    }

    private function notify(int $user, string $event, array $values): void
    {
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($user), $event, $values)));
    }

    private function tellTeam(string $event, int $order): void
    {
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins($event, ['order' => $order])));
    }
}
