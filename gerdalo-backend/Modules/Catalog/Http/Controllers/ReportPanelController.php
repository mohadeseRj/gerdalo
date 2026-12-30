<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Catalog\Services\Reports\AdminDashboard;
use Modules\Catalog\Services\Reports\Reports;
use Modules\Catalog\Services\Reports\ReportWorkbook;
use Modules\Catalog\Services\Reports\TehranPeriod;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

/** The dashboard of the panel and its reports (F-375, F-416, F-424). */
final class ReportPanelController
{
    public function __construct(private readonly Reports $reports) {}

    public function dashboard(Request $request, AdminDashboard $dashboard): JsonResponse
    {
        return $this->private($dashboard->for($request->user()));
    }

    /** The reports this colleague may open. */
    public function kinds(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->private([
            'kinds' => collect(Reports::KINDS)->filter(fn ($name, $kind) => $this->allowed($user, $kind))
                ->map(fn ($name, $kind) => ['key' => $kind, 'name' => $name])->values(),
            'export' => $user->can('panel.reports.export'),
        ]);
    }

    public function show(Request $request, string $kind): JsonResponse
    {
        return $this->private($this->reports->build($kind, $this->period($request, $kind)));
    }

    public function export(Request $request, string $kind, ReportWorkbook $workbook)
    {
        $period = $this->period($request, $kind);
        $path = $workbook->write($this->reports->build($kind, $period)['tables']);
        [$from, $to] = $period->days();
        LogService::audit($request->user(), 'reports', 'report.exported', compact('kind', 'from', 'to'));

        return response()->download($path, "report-$kind-$from-$to.xlsx", ['Cache-Control' => 'private, no-store'])->deleteFileAfterSend();
    }

    private function period(Request $request, string $kind): TehranPeriod
    {
        abort_unless($this->allowed($request->user(), $kind), 403);
        $data = $request->validate([
            'from' => 'required|date_format:Y-m-d',
            'to' => 'required|date_format:Y-m-d|after_or_equal:from',
        ]);

        return TehranPeriod::between($data['from'], $data['to']);
    }

    /** The money report is only for the finance role and the general manager (F-424). */
    private function allowed(User $user, string $kind): bool
    {
        if ($kind !== 'finance') return $user->can('panel.reports.view');

        return $user->can('panel.reports.view') && $user->hasAnyRole(['finance', PermissionCatalog::SUPER_ADMIN_ROLE]);
    }

    private function private(array $data): JsonResponse
    {
        return response()->json($data)->header('Cache-Control', 'private, no-store');
    }
}
