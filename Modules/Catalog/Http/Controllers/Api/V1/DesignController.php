<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Services\DesignFiles;
use Modules\Log\Models\LogEntry;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class DesignController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['product_type' => ['sometimes', 'string', 'max:255']]);
        $designs = Design::where('designer_id', $request->user()->id)
            ->when(isset($data['product_type']), fn ($query) => $query->where('product_type', $data['product_type']))
            ->withCount('versions')->with(['versions' => fn ($query) => $query->latest('version')->limit(1)])
            ->latest('id')->paginate(20);

        return response()->json($designs);
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->design($request)->load(['versions' => fn ($query) => $query->latest('version')])]);
    }

    public function upload(Request $request, DesignFiles $files): JsonResponse
    {
        $design = $request->route('design') !== null ? $this->design($request) : null;
        $data = $request->validate([
            'product_type' => $design ? ['prohibited'] : ['required', 'string', Rule::exists('designer_product_types', 'product_type')],
            'file' => ['required', 'file', 'max:25600'],
        ]);
        $policy = DesignerProductType::query()->findOrFail($design?->product_type ?? $data['product_type']);
        $version = $files->upload($request->user(), $policy, $request->file('file'), $design);

        return response()->json(['data' => $version], 201);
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
            LogEntry::create([
                'type' => 'audit', 'category' => 'catalog', 'action' => 'design_version.'.$status,
                'actor_id' => $request->user()->id, 'actor_type' => 'user', 'user_type' => 'admin',
                'subject_type' => 'design_version', 'subject_id' => $version->id, 'status' => 'success',
                'meta' => ['before' => null, 'after' => $status, 'reason' => $version->review_reason],
            ]);

            return $version;
        });

        return response()->json(['data' => $version]);
    }

    private function design(Request $request): Design
    {
        return Design::query()->when(! $request->routeIs('admin.designs.*'), fn ($query) => $query->where('designer_id', $request->user()->id))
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
