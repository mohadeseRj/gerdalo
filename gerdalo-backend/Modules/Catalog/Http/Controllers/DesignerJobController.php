<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\MarketplaceSettings;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Catalog\Services\Orders\OrderConflict;

/**
 * The studio's custom jobs (F-354 to F-357). Nothing here is read from the buyer's account or the
 * order's address, so no name, number or messenger of the customer can reach a designer.
 */
final class DesignerJobController
{
    /** Assignments whose work and files the designer still sees. */
    private const VISIBLE = ['new', 'accepted', 'approved'];

    public function __construct(private readonly DesignJobs $jobs) {}

    public function index(Request $request): JsonResponse
    {
        $this->jobs->sweep();
        $user = $request->user();
        $latest = DB::table('design_assignments')->where('designer_id', $user->id)->selectRaw('max(id)')->groupBy('job_id');
        $page = DB::table('design_assignments as a')->join('design_jobs as j', 'j.id', 'a.job_id')->join('orders as o', 'o.id', 'j.order_id')
            ->whereIn('a.id', $latest)->orderByDesc('a.id')
            ->paginate(20, ['a.*', 'j.state', 'j.pack_key', 'j.order_id', 'o.urgent', 'o.status as order_status']);

        return $this->private([
            'accepts' => (bool) $user->accepts_custom_work,
            'data' => collect($page->items())->map(fn ($row) => $this->summary($row, $request))->values(),
            'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
        ]);
    }

    public function show(Request $request): JsonResponse
    {
        $this->jobs->sweep();
        [$job, $assignment] = $this->mine($request);
        $row = (object) ((array) $assignment + ['state' => $job->state, 'pack_key' => $job->pack_key, 'order_id' => $job->order_id]
            + (array) DB::table('orders')->where('id', $job->order_id)->first(['urgent', 'status as order_status']));
        $row->id = $assignment->id;
        $summary = $this->summary($row, $request);
        // A job that was taken back keeps only its line in the list.
        if (!in_array($summary['status'], ['new', 'designing', 'review', 'changes', 'approved'], true)) return $this->private($summary);
        $english = app()->getLocale() === 'en';
        $lines = DesignJobs::packLines($job->order_id)[$job->pack_key] ?? [];
        $areas = DesignJobs::areas($job->model_id);
        $values = MarketplaceSettings::read()['values'];

        return $this->private($summary + [
            'model_id' => (int) $job->model_id,
            'brief' => $job->brief,
            'items' => collect($lines)->map(function ($line) use ($english) {
                $label = json_decode($line->label, true);
                $text = $label[$english ? 'en' : 'fa'] ?? $label['fa'];

                return ['color' => $text['color'] ?? null, 'size' => $text['size'] ?? null, 'quantity' => (int) $line->quantity];
            })->values(),
            'places' => array_values(array_filter($areas, fn ($area) => in_array($area['index'], json_decode($job->places, true), true))),
            'references' => DB::table('design_job_references')->where('job_id', $job->id)->orderBy('id')->pluck('id'),
            'versions' => DB::table('design_job_versions as v')->join('design_assignments as a', 'a.id', 'v.assignment_id')
                ->where('v.job_id', $job->id)->where('a.designer_id', $request->user()->id)->orderByDesc('v.number')
                ->get(['v.id', 'v.number', 'v.note', 'v.comment', 'v.created_at', 'v.files'])->map(fn ($version) => [
                    'id' => $version->id, 'number' => (int) $version->number, 'note' => $version->note, 'comment' => $version->comment,
                    'created_at' => $this->time($version->created_at),
                    'places' => array_column(json_decode($version->files, true)['places'], 'place'),
                ]),
            'questions' => DB::table('design_job_questions as q')->join('design_assignments as a', 'a.id', 'q.assignment_id')
                ->where('q.job_id', $job->id)->where('a.designer_id', $request->user()->id)->orderBy('q.id')
                ->get(['q.id', 'q.question', 'q.answer', 'q.created_at'])->map(fn ($item) => [
                    'id' => $item->id, 'question' => $item->question, 'answer' => $item->answer, 'at' => $this->time($item->created_at),
                ]),
            'limits' => ['mb' => (int) $values['print_mb'], 'minimum' => (int) $values['minimum_ppi'], 'warning' => (int) $values['warning_ppi']],
        ]);
    }

    public function accept(Request $request): JsonResponse
    {
        return $this->answer(fn () => $this->jobs->accept((int) $request->route('job'), $request->user()));
    }

    public function reject(Request $request): JsonResponse
    {
        $data = $request->validate(['reason' => 'nullable|string|max:500']);

        return $this->answer(fn () => $this->jobs->reject((int) $request->route('job'), $request->user(), $data['reason'] ?? null));
    }

    public function submit(Request $request): JsonResponse
    {
        $data = $request->validate([
            'preview' => 'required|file', 'files' => 'required|array|max:20', 'files.*' => 'required|file',
            'note' => 'nullable|string|max:1000', 'accept_low' => 'nullable|boolean',
        ]);

        return $this->answer(fn () => $this->jobs->submit((int) $request->route('job'), $request->user(), $request->file('preview'),
            $request->file('files'), $data['note'] ?? null, (bool) ($data['accept_low'] ?? false)));
    }

    public function ask(Request $request): JsonResponse
    {
        $data = $request->validate(['question' => 'required|string|max:1000']);

        return $this->answer(fn () => $this->jobs->ask((int) $request->route('job'), $request->user(), $data['question']));
    }

    /** "I take custom work": off means no new job, open ones go on (F-359). */
    public function availability(Request $request): JsonResponse
    {
        $data = $request->validate(['accepts' => 'required|boolean']);
        DB::table('users')->where('id', $request->user()->id)->update(['accepts_custom_work' => $data['accepts']]);

        return $this->private(['accepts' => (bool) $data['accepts']]);
    }

    public function reference(Request $request)
    {
        [$job] = $this->mine($request, open: true);

        return DesignJobPanelController::picture(DB::table('design_job_references')->where('job_id', $job->id)
            ->where('id', (int) $request->route('reference'))->value('path'));
    }

    public function versionFile(Request $request)
    {
        [$job] = $this->mine($request, open: true);
        $files = DB::table('design_job_versions as v')->join('design_assignments as a', 'a.id', 'v.assignment_id')
            ->where('v.job_id', $job->id)->where('a.designer_id', $request->user()->id)
            ->where('v.id', (int) $request->route('version'))->value('v.files');

        return DesignJobPanelController::picture(DesignJobPanelController::versionPath($files, (string) $request->route('name')));
    }

    /** @return array{0: object, 1: object} the job and the designer's newest assignment; anything else is 404 */
    private function mine(Request $request, bool $open = false): array
    {
        $job = DB::table('design_jobs')->where('id', (int) $request->route('job'))->first();
        $assignment = $job ? DB::table('design_assignments')->where('job_id', $job->id)
            ->where('designer_id', $request->user()->id)->orderByDesc('id')->first() : null;
        abort_unless($assignment && (!$open || in_array($assignment->status, self::VISIBLE, true)), 404);

        return [$job, $assignment];
    }

    /** The state of F-356 from the assignment and the job. */
    private function summary(object $row, Request $request): array
    {
        $line = DesignJobs::packLines($row->order_id)[$row->pack_key][0] ?? null;
        $label = $line ? json_decode($line->label, true) : [];
        $cancelled = !in_array($row->order_status, \Modules\Catalog\Services\Orders\OrderWorkflow::STATUSES, true);
        $status = match (true) {
            $row->status === 'approved' => 'approved',
            $cancelled && in_array($row->status, self::VISIBLE, true) => 'closed',
            $row->status === 'accepted' => $row->state,
            default => $row->status,
        };

        return [
            'id' => (int) $row->job_id, 'status' => $status,
            'product' => ($label[app()->getLocale() === 'en' ? 'en' : 'fa'] ?? $label['fa'] ?? [])['name'] ?? '',
            'image' => $label['image'] ?? null, 'urgent' => (bool) $row->urgent,
            'deadline' => $this->time($row->deadline), 'answer_due' => $this->time($row->answer_due),
            'fee' => $row->fee_toman === null ? null : (int) $row->fee_toman,
        ];
    }

    private function time(mixed $value): ?string
    {
        return $value ? Carbon::parse($value, config('app.timezone'))->toIso8601ZuluString() : null;
    }

    private function private(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }

    private function answer(Closure $action): JsonResponse
    {
        try {
            $action();

            return $this->private(['ok' => true]);
        } catch (OrderConflict) {
            return $this->private(['code' => 'job_changed'], 409);
        } catch (CartError $error) {
            return $this->private(['code' => $error->reason] + $error->data, $error->status);
        }
    }
}
