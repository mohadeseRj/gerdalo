<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\ContentTranslation;
use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\{DesignerProductType, Product, Variant};
use Modules\Catalog\Services\AdminTranslationService;
use Modules\Catalog\Services\CatalogVariantOptions;

class VariantController
{
    public function __construct(private readonly CatalogVariantOptions $options) {}

    public function index(int $productId)
    {
        $product=Product::findOrFail($productId);$items=Variant::where('product_model_id',$product->product_model_id)->orderBy('id')->get();$map=AdminTranslationService::map('variant',$items->pluck('id')->all());
        return response()->json([
            'languages' => AdminTranslationService::languages(),
            'variants' => $items->map(fn ($variant) => $this->present($variant, $map[$variant->id] ?? [])),
            'choices' => ['color' => CatalogVariantOptions::choices('color'), 'size' => CatalogVariantOptions::choices('size')],
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validateInput($request);
        [$translations] = $this->options->prepare($data, [], AdminTranslationService::languages());

        return DB::transaction(function () use ($data, $request, $translations) {
            $default = $translations[Language::defaultCode()] ?? [];
            $variant = Variant::create([
                'product_model_id' => $data['product_model_id'], 'sku' => $data['sku'],
                'price_toman' => (int) $data['price_toman'], 'stock' => (int) $data['stock'], 'is_active' => $data['is_active'],
                'color' => $default['color'] ?? null, 'size' => $default['size'] ?? null, 'model' => $default['model'] ?? null,
            ]);
            $this->saveTranslations($variant->id, $translations);
            \Modules\Catalog\Services\DiscountRules::lock();
            \Modules\Catalog\Services\DiscountRules::assertCompatible();
            app(\Modules\Catalog\Services\PriceTables::class)->repriceVariant($variant, $request->user());
            $this->audit($variant->id, $request->user()->id, 0, (int) $data['stock'], $data['reason']);

            return response()->json($this->present($variant->fresh(), AdminTranslationService::map('variant', [$variant->id])[$variant->id] ?? []), 201);
        });
    }

    public function update(Request $request,int $id)
    {
        $data = $this->validateInput($request, $id);
        return DB::transaction(function () use ($data, $id, $request) {
            $variant = Variant::findOrFail($id);
            abort_if($variant->raw_combination_key !== null, 409, 'این ترکیب در صفحهٔ کالای خام ویرایش می‌شود.');
            $product = $this->lockDesignerProduct($variant);
            abort_if($variant->version !== (int) $data['version'], 409, 'Variant changed; reload before editing.');
            $basePrice = (int) $data['price_toman'];
            if ($product && $basePrice > DesignerProductType::MAX_PRICE - ($product->designer_share_toman ?? 0)) {
                throw ValidationException::withMessages(['price_toman' => 'The base price plus the designer share exceeds the limit.']);
            }
            $existing = AdminTranslationService::map('variant', [$id])[$id] ?? [];
            [$translations, $changedOptions] = $this->options->prepare($data, $existing, AdminTranslationService::languages());
            $default = $translations[Language::defaultCode()] ?? [];
            $changes = [
                'sku' => $data['sku'], 'price_toman' => $basePrice, 'is_active' => $data['is_active'],
                'model' => $default['model'] ?? null,
                'version' => $data['version'] + 1, 'updated_at' => now(),
            ] + array_intersect_key($default, $changedOptions);
            $updated = DB::table('catalog_variants')->where('id', $id)->where('version', $data['version'])->update($changes);
            abort_if($updated !== 1, 409, 'Variant changed; reload before editing.');
            $this->saveTranslations($id, $translations);
            \Modules\Catalog\Services\DiscountRules::lock();
            \Modules\Catalog\Services\DiscountRules::assertCompatible();
            if ($basePrice !== $variant->price_toman) {
                app(\Modules\Catalog\Services\PriceTables::class)->repriceVariant($variant->refresh(), $request->user());
            }

            \Modules\Catalog\Services\RestockRequests::dispatch([$id]);

            return response()->json($this->present($variant->refresh(), AdminTranslationService::map('variant', [$id])[$id] ?? []));
        });
    }

    public function adjustInventory(Request $request,int $id)
    {
        $data=$request->validate(['stock'=>['required','integer','min:0','max:2147483647'],'reason'=>['required','string','max:500'],'version'=>['required','integer','min:1']]);
        return DB::transaction(function () use ($data, $request, $id) {
            $variant = Variant::findOrFail($id);
            abort_if($variant->raw_combination_key !== null, 409, 'موجودی این ترکیب در صفحهٔ کالای خام ویرایش می‌شود.');
            if ((int) $data['stock'] < $variant->reserved_stock) {
                throw ValidationException::withMessages(['stock' => 'موجودی از تعداد رزروشده کمتر است.']);
            }
            $this->lockDesignerProduct($variant);
            $updated = DB::table('catalog_variants')->where('id', $id)->where('version', $data['version'])
                ->update(['stock' => $data['stock'], 'version' => $data['version'] + 1, 'updated_at' => now()]);
            abort_if($updated !== 1, 409, 'Variant changed; reload before editing.');
            if ((int) $data['stock'] !== $variant->stock) {
                $this->audit($id, $request->user()->id, $variant->stock, (int) $data['stock'], $data['reason']);
            }
            \Modules\Catalog\Services\RestockRequests::dispatch([$id]);

            return response()->json($this->present($variant->refresh(), AdminTranslationService::map('variant', [$id])[$id] ?? []));
        });
    }

    private function lockDesignerProduct(Variant $variant): ?Product
    {
        abort_if(Product::query()->where('product_model_id', $variant->product_model_id)
            ->whereNotNull('ready_configuration')->exists(), 409, 'قیمت پایه و موجودی این ترکیب از کالای خام می‌آیند.');
        $product = Product::withTrashed()->where('product_model_id', $variant->product_model_id)
            ->whereNotNull('review_status')->lockForUpdate()->first();
        abort_if($product?->trashed(), 404);

        return $product;
    }

    public function history(int $id){Variant::findOrFail($id);return response()->json(DB::table('inventory_changes as c')->leftJoin('users as u','u.id','=','c.actor_id')->where('c.variant_id',$id)->orderByDesc('c.id')->select('c.*','u.first_name','u.last_name','u.email')->get());}

    private function validateInput(Request $request,?int $id=null):array
    {
        \App\Support\InputText::normalizeNumbers($request, 'price_toman', 'stock');
        $rules=['product_model_id'=>[$id===null?'required':'prohibited','integer','exists:product_models,id'],'sku'=>['required','string','max:255',Rule::unique('catalog_variants')->ignore($id)],'price_toman'=>['required','integer','min:0','max:9007199254740991'],'stock'=>[$id===null?'required':'prohibited','integer','min:0','max:2147483647'],'is_active'=>['required','boolean'],'reason'=>[$id===null?'required':'prohibited','string','max:500'],'version'=>[$id===null?'prohibited':'required','integer','min:1'],'translations'=>['required','array']];
        if ($id === null) {
            $rules['product_model_id'] = ['required', 'integer', Rule::exists('product_models', 'id')->where('studio_generated', 0)->whereNull('raw_status')];
        }
        $rules['color_key'] = $rules['size_key'] = ['sometimes', 'nullable', 'string', 'max:24'];
        foreach(AdminTranslationService::languages() as $language){$c=$language->code;$rules["translations.$c"]=['required','array'];foreach(['color','size','model']as$f)$rules["translations.$c.$f"]=['nullable','string','max:255',function($a,$v,$fail){if($v!==null&&preg_match('/<\s*script\b|javascript\s*:|on\w+\s*=/iu',(string)$v))$fail("The $a field contains unsafe content.");}];}
        return $request->validate($rules);
    }

    private function saveTranslations(int$id,array$translations):void{foreach(AdminTranslationService::languages()as$language){$c=$language->code;$t=$translations[$c]??[];$values=array_map(fn($v)=>$v===null?null:trim((string)$v),['color'=>$t['color']??null,'size'=>$t['size']??null,'model'=>$t['model']??null]);if(collect($values)->filter(fn($v)=>$v!=='')->isEmpty()){ContentTranslation::where('variant_id',$id)->where('locale',$c)->delete();continue;}ContentTranslation::firstOrNew(['variant_id'=>$id,'locale'=>$c],['status'=>'published'])->fill(array_merge(['entity_type'=>'variant'], $values))->save();}}
    private function present(Variant $variant, array $translations): array
    {
        return [
            'id' => $variant->id, 'product_model_id' => $variant->product_model_id, 'sku' => $variant->sku,
            'price_toman' => $variant->price_toman, 'stock' => $variant->stock, 'reserved_stock' => (int) $variant->reserved_stock, 'is_active' => $variant->is_active,
            'version' => $variant->version, 'color' => $variant->color, 'size' => $variant->size,
            'translations' => $translations, 'updated_at' => $variant->updated_at,
        ];
    }
    private function audit(int$id,int$actor,int$before,int$after,string$reason):void{DB::table('inventory_changes')->insert(['variant_id'=>$id,'actor_id'=>$actor,'before'=>$before,'after'=>$after,'delta'=>$after-$before,'reason'=>$reason,'created_at'=>now(),'updated_at'=>now()]);}
}
