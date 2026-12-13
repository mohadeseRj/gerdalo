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
use Modules\Log\Services\LogService;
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
        $version = $files->upload($request->user(), $policy, $request->file('file'), $design);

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

    public function review(Request $request): JsonResponse
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:2000']]);
        $status = $request->route('action') === 'approve' ? 'approved' : 'rejected';
        $design = $this->design($request);
        $version = DB::transaction(function () use ($request, $data, $status, $design) {
            $version = $design->versions()->lockForUpdate()->findOrFail($request->route('version'));
            abort_if($version->review_status !== null, 409);
            $version->update(['review_status' => $status, 'review_reason' => $data['reason'] ?? null]);
            LogService::audit($request->user(), 'catalog', 'design_version.'.$status, [
                'before' => null, 'after' => $status, 'reason' => $version->review_reason,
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
