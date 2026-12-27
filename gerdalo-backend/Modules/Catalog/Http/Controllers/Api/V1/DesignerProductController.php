<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Http\Requests\Api\V1\DesignerModelOptionsRequest;
use Modules\Catalog\Http\Requests\Api\V1\DesignerProductIndexRequest;
use Modules\Catalog\Http\Requests\Api\V1\DesignerProductVersionRequest;
use Modules\Catalog\Http\Requests\Api\V1\SaveDesignerProductRequest;
use Modules\Catalog\Http\Requests\Api\V1\UpdateDesignerProductTaxonomiesRequest;
use Modules\Catalog\Http\Resources\Api\V1\DesignerProductResource;
use Modules\Catalog\Http\Resources\Api\V1\DesignerProductSummaryResource;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\AdminTranslationService;
use Modules\Catalog\Services\CatalogProductAttributes;
use Modules\Catalog\Services\DesignerModelOptions;
use Modules\Catalog\Services\DesignerProductWorkflow;

final class DesignerProductController extends Controller
{
    public function __construct(private DesignerModelOptions $options, private DesignerProductWorkflow $workflow) {}

    public function index(DesignerProductIndexRequest $request): JsonResponse
    {
        $data = $request->validated();
        $page = $this->workflow->ownedProducts($request->user())->with('productModel:id,product_type')->latest('id')
            ->when(isset($data['status']), fn ($query) => $query->where('review_status', $data['status']))
            ->paginate(20)->through(fn (Product $product) => (new DesignerProductSummaryResource($product))->resolve($request));

        return $this->panelPage($page);
    }

    public function choices(DesignerModelOptionsRequest $request): JsonResponse
    {
        $input = $request->validated();
        $models = $this->options->eligible($input['product_type'])->get()->map(fn ($model) => [
            'id' => $model->id, 'name' => $model->name,
            'price_ready' => (bool) $model->price_ready,
            'variants' => $model->variants->map(fn (Variant $variant) => [
                'estimate' => app(\Modules\Catalog\Services\PriceTables::class)->estimate($model, $variant, $input['design_factor'] ?? 100),
                'id' => $variant->id, 'name' => implode(' · ', array_filter([$variant->model, $variant->color, $variant->size])) ?: $variant->sku,
                'base_price_toman' => $variant->price_toman,
            ]),
        ]);

        return $this->panelData($models);
    }

    public function show(Request $request): JsonResponse
    {
        return $this->panelData((new DesignerProductResource($this->workflow->ownedProducts($request->user())->findOrFail($request->route('product'))))->resolve($request));
    }

    public function attributeFields(Request $request, CatalogProductAttributes $attributes): JsonResponse
    {
        $input = $request->validate([
            'product_id' => ['required_without:product_type', 'prohibits:product_type', 'integer', 'min:1'],
            'product_type' => ['required_without:product_id', 'string', Rule::exists('designer_product_types', 'product_type')],
            'model_ids' => ['sometimes', 'array', 'list', 'max:250'],
            'model_ids.*' => ['integer', 'min:1', 'distinct'],
        ]);
        if (isset($input['product_id'])) {
            $product = $this->workflow->ownedProducts($request->user())->findOrFail($input['product_id']);
            $categoryId = $product->productModel?->category_id;
        } else {
            $type = $input['product_type'];
            $selection = $this->options->eligible($type)->whereIn('id', $input['model_ids'] ?? [])->first();
            $categoryId = $this->options->category($type, $selection?->category_id);
        }

        return $this->panelData(['category_id' => $categoryId, 'fields' => $attributes->fields($categoryId)])->header('Cache-Control', 'no-store');
    }

    public function save(SaveDesignerProductRequest $request): JsonResponse
    {
        $id = $request->route('product');
        $data = $request->validated();

        $product = $this->workflow->save($request, $data);

        return $this->panelData((new DesignerProductResource($product))->resolve($request), $id ? 200 : 201);
    }

    public function updateTaxonomies(UpdateDesignerProductTaxonomiesRequest $request): JsonResponse
    {
        $product = $this->workflow->updateTaxonomies($request, $request->validated(), $request->product);

        return $this->panelData((new DesignerProductResource($product))->resolve($request));
    }

    public function submit(DesignerProductVersionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $product = $this->workflow->submit($request, $data);

        return $this->panelData((new DesignerProductResource($product))->resolve($request));
    }

    public function destroy(DesignerProductVersionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $this->workflow->destroy($request, $data);

        return response()->json(null, 204);
    }

    public function decide(Request $request): JsonResponse
    {
        $action = $request->route('action');
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'reason' => [$action === 'reject' ? 'required' : 'nullable', 'string', 'max:2000'],
        ]);
        $product = $this->workflow->decide($request, $data, $action);

        return $this->panelData((new DesignerProductResource($product))->resolve($request));
    }

    public function approveAndPublish(DesignerProductVersionRequest $request): JsonResponse
    {
        $product = DB::transaction(function () use ($request) {
            $product = $this->workflow->decide($request, $request->validated(), 'approve');
            if ($product->designVersion()->lockForUpdate()->first()?->review_status !== 'approved') {
                throw ValidationException::withMessages(['design_version_id' => 'پیش از انتشار، نسخهٔ طرح را تأیید کنید.']);
            }
            $before = AdminTranslationService::map('product', [$product->id])[$product->id] ?? [];
            $active = AdminTranslationService::languages()->pluck('code')->all();
            $variants = AdminTranslationService::variantsByModel([$product->product_model_id])[$product->product_model_id] ?? [];
            $changes = [];
            foreach (array_intersect_key($before, array_flip($active)) as $locale => $text) {
                if (filled(trim(strip_tags($text['description'] ?? ''))) && AdminTranslationService::missing($text, $variants, $locale) === []) {
                    $changes[$locale] = array_replace($text, ['status' => 'published', 'published_at' => null]);
                }
            }
            if ($changes === []) {
                throw ValidationException::withMessages(['translations' => 'نام، توضیح و تنوع‌ها باید در دست‌کم یک زبان کامل باشند.']);
            }
            $product->fill(['status' => 'published', 'is_visible' => true, 'published_at' => now()])->save();
            AdminTranslationService::save($request, $product, 'product', $changes, $before, $variants);

            return $product;
        });

        return $this->panelData((new DesignerProductResource($product))->resolve($request));
    }
}
