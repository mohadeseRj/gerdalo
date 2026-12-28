<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Http\Requests\Api\V1\DesignIndexRequest;
use Modules\Catalog\Http\Requests\Api\V1\UploadDesignRequest;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\DesignPrintSettings;
use Modules\Log\Services\LogService;
use Modules\Users\Support\DesignerTerms;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class DesignController extends Controller
{
    public function index(DesignIndexRequest $request): JsonResponse
    {
        $data = $request->validated();
        $designs = Design::query()->ownedByDesigner($request->user()->id)
            ->when(isset($data['product_type']), fn ($query) => $query->where('product_type', $data['product_type']))
            ->withCount('versions')->with(['versions' => fn ($query) => $query->latest('version')->limit(1)])
            ->latest('id')->paginate(20);

        return $this->panelPage($designs);
    }

    public function show(Request $request): JsonResponse
    {
        return $this->panelData($this->design($request)->load(['versions' => fn ($query) => $query->latest('version')]));
    }

    public function upload(UploadDesignRequest $request, DesignFiles $files): JsonResponse
    {
        $design = $request->design;
        $data = $request->validated();
        $policy = DesignerProductType::query()->findOrFail($design?->product_type ?? $data['product_type']);
        $version = $files->upload($request->user(), $policy, $request->file('file'), $design, $request->boolean('submit_for_review', true));

        return $this->panelData($version, 201);
    }

    public function download(Request $request): StreamedResponse
    {
        $version = $this->version($request);
        $name = "design-{$version->design_id}-v{$version->version}.".pathinfo($version->original_path, PATHINFO_EXTENSION);

        return Storage::disk(DesignFiles::DISK)->download($version->original_path, $name, $this->headers($version->mime_type));
    }

    public function preview(Request $request): StreamedResponse
    {
        $version = $this->version($request);

        return Storage::disk(DesignFiles::DISK)->response($version->preview_path, 'preview.webp', $this->headers('image/webp'));
    }

    public function submit(Request $request, DesignerTerms $terms): JsonResponse
    {
        $terms->ensureCanSubmit($request->user());
        $design = $this->design($request);
        $version = DB::transaction(function () use ($request, $design) {
            $version = $design->versions()->lockForUpdate()->findOrFail($request->route('version'));
            abort_unless($version->review_status === 'draft', 409);
            abort_if(\Modules\Catalog\Models\StudioWork::where('draft->file', $version->id)->exists(), 409);
            $version->update(['review_status' => null]);
            \Modules\Users\Notifications\NoticePublisher::admins('admin_review');

            return $version;
        });

        return $this->panelData($version);
    }

    public function review(Request $request, DesignPrintSettings $settings): JsonResponse
    {
        $action = $request->route('action');
        [$before, $status] = match ($action) {
            'approve' => [null, 'approved'],
            'reject' => [null, 'rejected'],
            'deactivate' => ['approved', 'inactive'],
            'reactivate' => ['inactive', 'approved'],
            'settings' => ['approved', 'approved'],
        };
        $configure = $action === 'settings' || ($action === 'approve' && $request->route('catalog_review'));
        $rules = $configure ? [
            'model_ids' => ['required', 'array', 'list', 'min:1'], 'model_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'share_toman' => ['required', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
        ] : ($action === 'reject' ? ['reason' => ['required', 'string', 'max:2000']] : []);
        $design = $this->design($request);
        $version = DB::transaction(function () use ($request, $rules, $configure, $before, $status, $design, $settings, $action) {
            $policy = $configure ? DesignerProductType::query()->lockForUpdate()->findOrFail($design->product_type) : null;
            $version = $design->versions()->lockForUpdate()->findOrFail($request->route('version'));
            abort_unless($version->review_status === $before, 409);
            abort_if(\Modules\Catalog\Models\StudioWork::where('draft->file', $version->id)->exists(), 409);
            $data = $request->validate($rules);
            if ($policy) {
                $settings->save($version, $policy, $data);
            }
            $version->fill(['review_status' => $status, 'review_reason' => $data['reason'] ?? null])->save();
            if (in_array($action, ['approve', 'reject'], true)) {
                \Modules\Users\Notifications\NoticePublisher::review($design->designer, 'design_review', $status);
            }
            LogService::audit($request->user(), 'catalog', 'design_version.'.($action === 'settings' ? 'settings' : $status), [
                'before' => $before, 'after' => $status, 'reason' => $version->review_reason,
                ...array_intersect_key($data, array_flip(['model_ids', 'share_toman'])),
            ], 'design_version', $version->id);

            return $version;
        });

        return $this->panelData($version);
    }

    private function design(Request $request): Design
    {
        return Design::query()->when(! $request->routeIs('admin.designs.*'), fn ($query) => $query->ownedByDesigner($request->user()->id))
            ->findOrFail($request->route('design'));
    }

    private function version(Request $request): DesignVersion
    {
        return $this->design($request)->versions()->findOrFail($request->route('version'));
    }

    private function headers(string $mime): array
    {
        return ['Content-Type' => $mime, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store'];
    }
}
