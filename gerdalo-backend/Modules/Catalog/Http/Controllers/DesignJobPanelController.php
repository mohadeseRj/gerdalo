<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\MarketplaceSettings;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Orders\DesignImages;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Catalog\Services\Orders\DesignRequests;
use Modules\Catalog\Services\Orders\OrderConflict;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Policies\DesignerPanelPolicy;

/** The stage by stage page of orders with a design pack (F-387). */
final class DesignJobPanelController
{
    public function __construct(private readonly DesignJobs $jobs) {}

    /** Every open pack order by design stage; urgent ones come first in each. */
    public function index(Request $request): JsonResponse
    {
        $this->jobs->sweep();
        $orders = Order::whereNotNull('quote')->whereNotNull('design_stage')->whereIn('status', DesignJobs::OPEN)
            ->orderByDesc('urgent')->orderBy('id')->limit(200)->get();
        foreach ($orders as $order) $this->jobs->ensure($order->id);
        $ids = $orders->pluck('id');
        $jobs = DB::table('design_jobs')->whereIn('order_id', $ids)->orderBy('id')->get()->groupBy('order_id');
        $all = $jobs->flatten(1)->pluck('id');
        $held = DB::table('design_assignments as a')->join('users as u', 'u.id', 'a.designer_id')->whereIn('a.job_id', $all)
            ->whereIn('a.status', ['new', 'accepted', 'approved'])->get(['a.job_id', 'a.deadline', 'u.first_name', 'u.last_name'])->keyBy('job_id');
        $asked = DB::table('design_job_questions')->whereIn('job_id', $all)->whereNull('answer')
            ->selectRaw('job_id, count(*) as total')->groupBy('job_id')->pluck('total', 'job_id');
        $columns = array_fill_keys(['contact', 'coordination', 'assigned', 'designing', 'review', 'approved'], []);
        foreach ($orders as $order) {
            $lines = DesignJobs::packLines($order->id);
            foreach ($jobs[$order->id] ?? [] as $job) {
                if ($job->state === 'dropped') continue;
                $column = $order->design_stage === DesignRequests::CONTACT ? 'contact' : ($job->state === 'changes' ? 'designing' : $job->state);
                $who = $held[$job->id] ?? null;
                $columns[$column][] = [
                    'order' => $order->id, 'job' => $job->id, 'urgent' => (bool) $order->urgent, 'status' => $order->status,
                    'product' => $this->label($lines[$job->pack_key][0] ?? null)['name'] ?? '',
                    'designer' => $who ? trim($who->first_name.' '.$who->last_name) : null,
                    'deadline' => $who ? $this->time($who->deadline) : null,
                    'changes' => $job->state === 'changes', 'questions' => (int) ($asked[$job->id] ?? 0),
                ];
            }
        }

        return $this->private(['columns' => $columns]);
    }

    public function show(Request $request, int $order): JsonResponse
    {
        $this->jobs->sweep($order);
        $row = Order::whereNotNull('quote')->whereNotNull('design_stage')->findOrFail($order);
        $this->jobs->ensure($row->id);
        $lines = DesignJobs::packLines($row->id);
        $jobs = DB::table('design_jobs')->where('order_id', $row->id)->orderBy('id')->get();
        $ids = $jobs->pluck('id');
        $group = fn (string $table) => DB::table($table)->whereIn('job_id', $ids)->orderBy('id')->get()->groupBy('job_id');
        [$assignments, $versions, $questions, $references] = [$group('design_assignments'), $group('design_job_versions'),
            $group('design_job_questions'), $group('design_job_references')];
        $names = DB::table('users')->whereIn('id', $assignments->flatten(1)->pluck('designer_id'))
            ->get(['id', 'first_name', 'last_name'])->mapWithKeys(fn ($user) => [$user->id => trim($user->first_name.' '.$user->last_name)]);
        $packs = collect($row->snapshot['packs'] ?? [])->keyBy('key');
        $buyer = DB::table('users')->where('id', $row->user_id)->first(['first_name', 'last_name', 'phone']);
        $warning = (int) MarketplaceSettings::read()['values']['warning_ppi'];

        return $this->private([
            'id' => $row->id, 'status' => $row->status, 'urgent' => (bool) $row->urgent, 'stage' => $row->design_stage,
            'open' => in_array($row->status, DesignJobs::OPEN, true), 'waits' => DesignJobs::waits($row->id),
            'contact' => DesignRequests::contact($row->design_contact),
            'buyer' => ['name' => trim($buyer->first_name.' '.$buyer->last_name), 'phone' => $buyer->phone],
            'jobs' => $jobs->map(function ($job) use ($lines, $assignments, $versions, $questions, $references, $names, $packs, $warning) {
                return [
                    'id' => $job->id, 'state' => $job->state, 'revision' => (int) $job->revision,
                    'product' => $this->label($lines[$job->pack_key][0] ?? null)['name'] ?? '',
                    'pack' => $packs[$job->pack_key]['name']['fa'] ?? '',
                    'items' => collect($lines[$job->pack_key] ?? [])->map(fn ($line) => [
                        'color' => $this->label($line)['color'] ?? null, 'size' => $this->label($line)['size'] ?? null,
                        'quantity' => (int) $line->quantity,
                    ])->values(),
                    'areas' => DesignJobs::areas($job->model_id), 'places' => json_decode($job->places, true),
                    'contact_result' => $job->contact_result, 'brief' => $job->brief,
                    'settled_outside' => (bool) $job->settled_outside, 'dropped_reason' => $job->dropped_reason,
                    'references' => collect($references[$job->id] ?? [])->pluck('id'),
                    'assignments' => collect($assignments[$job->id] ?? [])->map(fn ($item) => [
                        'id' => $item->id, 'designer_id' => $item->designer_id, 'designer' => $names[$item->designer_id] ?? '',
                        'fee' => $item->fee_toman === null ? null : (int) $item->fee_toman, 'status' => $item->status, 'reason' => $item->reason,
                        'accepted' => $item->accepted_at !== null,
                        'deadline' => $this->time($item->deadline), 'answer_due' => $this->time($item->answer_due),
                        'created_at' => $this->time($item->created_at),
                    ])->reverse()->values(),
                    'versions' => collect($versions[$job->id] ?? [])->map(function ($version) use ($assignments, $job, $names, $warning) {
                        $by = collect($assignments[$job->id] ?? [])->firstWhere('id', $version->assignment_id);

                        return [
                            'id' => $version->id, 'number' => (int) $version->number, 'designer' => $names[$by?->designer_id] ?? '',
                            'note' => $version->note, 'comment' => $version->comment, 'created_at' => $this->time($version->created_at),
                            'files' => array_map(fn ($file) => ['place' => $file['place'], 'name' => $file['name'],
                                'ppi' => $file['ppi'], 'low' => $file['ppi'] < $warning], json_decode($version->files, true)['places']),
                            'client' => $version->client_ok_at ? ['at' => $this->time($version->client_ok_at), 'by' => $version->client_ok_by] : null,
                            'print' => $version->print_ok_at ? ['at' => $this->time($version->print_ok_at), 'by' => $version->print_ok_by] : null,
                        ];
                    })->reverse()->values(),
                    'questions' => collect($questions[$job->id] ?? [])->map(fn ($item) => [
                        'id' => $item->id, 'question' => $item->question, 'answer' => $item->answer,
                        'by' => $item->answered_by, 'at' => $this->time($item->created_at),
                    ])->values(),
                ];
            }),
            'designers' => $this->designers(),
            'can' => ['update' => $request->user()->can('panel.custom_orders.update'),
                'approve' => $request->user()->can('panel.custom_orders.approve')],
        ]);
    }

    public function contact(Request $request, int $order): JsonResponse
    {
        $request->merge(['phone' => DesignRequests::mobile((string) $request->input('phone'))]);
        $data = $request->validate([
            'phone' => ['required', 'regex:/^09\d{9}$/'],
            'messenger' => ['required', Rule::in(DesignRequests::MESSENGERS)],
            'handle' => 'required|string|max:100',
        ]);

        return $this->answer(fn () => $this->jobs->contact($order, $request->user(), $data));
    }

    public function brief(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate([
            'revision' => 'required|integer', 'contact_result' => 'nullable|string|max:2000', 'brief' => 'nullable|string|max:3000',
            'places' => 'present|array|list|max:20', 'places.*' => 'integer|min:0',
        ]);

        return $this->answer(fn () => $this->jobs->brief($order, $job, $request->user(), (int) $data['revision'], $data));
    }

    public function assign(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate([
            'revision' => 'required|integer', 'designer_id' => 'required|integer', 'deadline' => 'required|date',
            'fee_toman' => 'nullable|integer|min:0|max:1000000000', 'reason' => 'nullable|string|max:500',
        ]);

        return $this->answer(fn () => $this->jobs->assign($order, $job, $request->user(), (int) $data['revision'], $data));
    }

    public function changes(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate(['revision' => 'required|integer', 'comment' => 'required|string|max:1000', 'deadline' => 'nullable|date']);

        return $this->answer(fn () => $this->jobs->changes($order, $job, $request->user(), (int) $data['revision'],
            $data['comment'], $data['deadline'] ?? null));
    }

    public function approvals(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate(['revision' => 'required|integer', 'version' => 'required|integer',
            'client' => 'required|boolean', 'print' => 'required|boolean']);

        return $this->answer(fn () => $this->jobs->approve($order, $job, $request->user(), (int) $data['revision'],
            (int) $data['version'], (bool) $data['client'], (bool) $data['print']));
    }

    public function drop(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate(['revision' => 'required|integer', 'reason' => 'required|string|max:500']);

        return $this->answer(fn () => $this->jobs->drop($order, $job, $request->user(), (int) $data['revision'], $data['reason']));
    }

    public function restore(Request $request, int $order, int $job): JsonResponse
    {
        $data = $request->validate(['revision' => 'required|integer']);

        return $this->answer(fn () => $this->jobs->restore($order, $job, $request->user(), (int) $data['revision']));
    }

    public function reply(Request $request, int $order, int $job, int $question): JsonResponse
    {
        $data = $request->validate(['answer' => 'required|string|max:1000']);

        return $this->answer(fn () => $this->jobs->answer($order, $job, $request->user(), $question, $data['answer']));
    }

    /** A picture the designer works from; the team confirms the buyer allows it (F-387). */
    public function addReference(Request $request, int $order, int $job): JsonResponse
    {
        $request->validate(['file' => 'required|file', 'allowed' => 'accepted']);
        $item = $this->job($order, $job);
        abort_if($item->state === 'dropped', 409);
        abort_if(DB::table('design_job_references')->where('job_id', $item->id)->count() >= 10, 422, 'حداکثر ۱۰ تصویر مرجع.');
        $file = DesignImages::read($request->file('file'), 'file');
        $path = "design-jobs/$item->id/references/".Str::uuid().'.png';
        EditorProjects::disk()->put($path, DesignImages::png($file));
        DB::table('design_job_references')->insert([
            'job_id' => $item->id, 'path' => $path, 'mime' => 'image/png', 'hash' => $file['hash'], 'created_at' => now(),
        ]);

        return $this->private(['ok' => true]);
    }

    public function removeReference(int $order, int $job, int $reference): JsonResponse
    {
        $item = $this->job($order, $job);
        $found = DB::table('design_job_references')->where('job_id', $item->id)->where('id', $reference)->first();
        abort_unless($found, 404);
        DB::table('design_job_references')->where('id', $found->id)->delete();
        EditorProjects::disk()->delete($found->path);

        return $this->private(['ok' => true]);
    }

    public function reference(int $order, int $job, int $reference)
    {
        $item = $this->job($order, $job);

        return self::picture(DB::table('design_job_references')->where('job_id', $item->id)->where('id', $reference)->value('path'));
    }

    /** A file of a version: "preview" or the number of a print place. */
    public function versionFile(int $order, int $job, int $version, string $name)
    {
        $item = $this->job($order, $job);

        return self::picture(self::versionPath(DB::table('design_job_versions')->where('job_id', $item->id)->where('id', $version)->value('files'), $name));
    }

    public static function versionPath(?string $files, string $name): ?string
    {
        $files = $files ? json_decode($files, true) : null;
        if (!$files) return null;

        return $name === 'preview' ? $files['preview'] : (collect($files['places'])->firstWhere('place', (int) $name)['file'] ?? null);
    }

    public static function picture(?string $path)
    {
        abort_unless($path && EditorProjects::disk()->exists($path), 404);

        return EditorProjects::disk()->response($path, null, [
            'Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Active designers who take custom work, with their field and how many jobs they hold (F-387). */
    private function designers(): array
    {
        $open = DB::table('design_assignments')->whereIn('status', ['new', 'accepted'])
            ->selectRaw('designer_id, count(*) as total')->groupBy('designer_id')->pluck('total', 'designer_id');

        return User::query()->designers()->where('is_active', true)->where('accepts_custom_work', true)->orderBy('first_name')->get()
            ->filter(fn (User $user) => DesignerPanelPolicy::access($user))->map(fn (User $user) => [
                'id' => $user->id, 'name' => trim($user->first_name.' '.$user->last_name),
                'specialties' => implode('، ', array_filter((array) json_decode((string) DB::table('users')->where('id', $user->id)->value('artist_specialties'), true), 'is_string')),
                'open' => (int) ($open[$user->id] ?? 0),
            ])->values()->all();
    }

    private function job(int $order, int $job): object
    {
        $found = DB::table('design_jobs')->where('order_id', $order)->where('id', $job)->first();
        abort_unless($found, 404);

        return $found;
    }

    private function label(?object $line): array
    {
        return $line ? json_decode($line->label, true)['fa'] : [];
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
            return $this->private(['code' => 'order_changed'], 409);
        } catch (CartError $error) {
            return $this->private(['code' => $error->reason], $error->status);
        }
    }
}
