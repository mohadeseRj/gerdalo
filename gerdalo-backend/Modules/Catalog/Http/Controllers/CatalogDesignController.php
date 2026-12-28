<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Exceptions\DecoderException;
use Intervention\Image\ImageManager;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\DesignPrintSettings;
use Modules\Users\Models\User;

final class CatalogDesignController
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:255'],
            'designer_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', Rule::in(DesignVersion::REVIEW_STATES)],
        ]);
        $query = DesignVersion::query()->whereNotIn('id', \Modules\Catalog\Models\StudioWork::query()->select('draft->file')->whereNotNull('draft->file'))
            ->where('version', DB::table('design_versions as v')->selectRaw('MAX(v.version)')->whereColumn('v.design_id', 'design_versions.design_id'))
            ->when(isset($filters['designer_id']), fn ($versions) => $versions
                ->whereHas('design', fn ($designs) => $designs->ownedByDesigner($filters['designer_id'])));
        if (filled($filters['q'] ?? null)) {
            $pattern = '%'.strtr(trim($filters['q']), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $query->whereRaw("original_name LIKE ? ESCAPE '!'", [$pattern]);
        }
        $counts = (clone $query)->selectRaw("COALESCE(review_status, 'pending_review') AS state, COUNT(*) AS total")
            ->groupByRaw("COALESCE(review_status, 'pending_review')")->pluck('total', 'state')->map(fn ($total) => (int) $total);
        $counts = array_replace(array_fill_keys(DesignVersion::REVIEW_STATES, 0), $counts->all());
        if (isset($filters['status'])) {
            $query->where('review_status', $filters['status'] === 'pending_review' ? null : $filters['status']);
        }
        $page = $query->with('design.designer:id,first_name,last_name')->latest('id')->paginate(20)
            ->through($this->row(...));
        $designers = User::withTrashed()->whereIn('id', Design::query()->select('designer_id'))
            ->orderBy('first_name')->orderBy('last_name')->orderBy('id')->get(['id', 'first_name', 'last_name'])
            ->map($this->designer(...));

        return response()->json(['items' => $page->items(), 'total' => $page->total(), 'counts' => $counts, 'designers' => $designers]);
    }

    public function show(int $design, int $version, DesignPrintSettings $settings): JsonResponse
    {
        $item = $this->version($design, $version)->load('design.designer:id,first_name,last_name');
        $policy = DesignerProductType::query()->findOrFail($item->design->product_type);
        $models = $settings->models($policy->getKey())->get(['id', 'name'])->sortBy('name')->values();
        $proposal = Product::query()->where('design_version_id', $item->id)
            ->where('designer_id', $item->design->designer_id)->whereNull('ready_configuration')->latest('id')->first();

        return response()->json($this->row($item) + [
            'review_reason' => $item->review_reason, 'share_toman' => $item->review_share_toman,
            'share_min_toman' => (int) $policy->share_min_toman, 'share_max_toman' => (int) $policy->share_max_toman,
            'model_ids' => $item->printModels()->pluck('product_models.id'),
            'suggested_model_ids' => $proposal?->selectedModels()->whereIntegerInRaw('product_models.id', $models->modelKeys())->pluck('product_models.id') ?? [],
            'suggested_share_toman' => $proposal?->designer_share_toman,
            'models' => $models,
            'versions' => $item->design->versions()->latest('version')->get(['id', 'version']),
        ]);
    }

    public function preview(Request $request, int $design, int $version): Response
    {
        $item = $this->version($design, $version);
        $bytes = Storage::disk(DesignFiles::DISK)->get($item->preview_path);
        abort_unless(is_string($bytes), 404);
        $size = $request->boolean('thumbnail') ? 96 : 640;
        try {
            $image = (new ImageManager(new Driver))->read($bytes)->scaleDown(width: $size, height: $size)->toWebp(62);
        } catch (DecoderException) {
            abort(404);
        }

        return response((string) $image, 200, [
            'Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
        ]);
    }

    private function version(int $design, int $version): DesignVersion
    {
        return DesignVersion::query()->where('design_id', $design)->findOrFail($version);
    }

    private function row(DesignVersion $version): array
    {
        return [
            'id' => $version->design_id, 'version_id' => $version->id, 'title' => $version->original_name,
            'status' => $version->review_status ?? 'pending_review', 'created_at' => $version->created_at,
            'designer' => $this->designer($version->design->designer),
        ];
    }

    private function designer(User $designer): array
    {
        return ['id' => $designer->id, 'name' => trim("$designer->first_name $designer->last_name")];
    }
}
