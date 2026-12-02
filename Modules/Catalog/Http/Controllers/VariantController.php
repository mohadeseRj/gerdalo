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

class VariantController
{
    public function index(int $productId)
    {
        $product=Product::findOrFail($productId);$items=Variant::where('product_model_id',$product->product_model_id)->orderBy('id')->get();$map=AdminTranslationService::map('variant',$items->pluck('id')->all());
        return response()->json(['languages'=>AdminTranslationService::languages(),'variants'=>$items->map(fn($v)=>$this->present($v,$map[$v->id]??[]))]);
    }

    public function store(Request $request)
    {
        $data=$this->validateInput($request);return DB::transaction(function()use($data,$request){$default=$data['translations'][Language::defaultCode()]??[];$variant=Variant::create(['product_model_id'=>$data['product_model_id'],'sku'=>$data['sku'],'price_toman'=>(int)$data['price_toman'],'stock'=>(int)$data['stock'],'is_active'=>$data['is_active']??true,'color'=>$default['color']??null,'size'=>$default['size']??null,'model'=>$default['model']??null]);$this->saveTranslations($variant->id,$data['translations']);$this->audit($variant->id,$request->user()->id,0,(int)$data['stock'],$data['reason']);return response()->json($this->present($variant->fresh(),AdminTranslationService::map('variant',[$variant->id])[$variant->id]??[]),201);});
    }

    public function update(Request $request,int $id)
    {
        $data = $this->validateInput($request, $id);
        return DB::transaction(function () use ($data, $id) {
            $variant = Variant::findOrFail($id);
            $product = $this->lockDesignerProduct($variant);
            $basePrice = (int) $data['price_toman'];
            if ($product && $basePrice > DesignerProductType::MAX_PRICE - ($product->designer_share_toman ?? 0)) {
                throw ValidationException::withMessages(['price_toman' => 'The base price plus the designer share exceeds the limit.']);
            }
            $default = $data['translations'][Language::defaultCode()] ?? [];
            $changes = [
                'sku' => $data['sku'], 'price_toman' => $basePrice, 'is_active' => $data['is_active'],
                'color' => $default['color'] ?? null, 'size' => $default['size'] ?? null, 'model' => $default['model'] ?? null,
                'version' => $data['version'] + 1, 'updated_at' => now(),
            ];
            $updated = DB::table('catalog_variants')->where('id', $id)->where('version', $data['version'])->update($changes);
            abort_if($updated !== 1, 409, 'Variant changed; reload before editing.');
            $this->saveTranslations($id, $data['translations']);

            return response()->json($this->present($variant->refresh(), AdminTranslationService::map('variant', [$id])[$id] ?? []));
        });
    }

    public function adjustInventory(Request $request,int $id)
    {
        $data=$request->validate(['stock'=>['required','integer','min:0','max:2147483647'],'reason'=>['required','string','max:500'],'version'=>['required','integer','min:1']]);
        return DB::transaction(function () use ($data, $request, $id) {
            $variant = Variant::findOrFail($id);
            $this->lockDesignerProduct($variant);
            $updated = DB::table('catalog_variants')->where('id', $id)->where('version', $data['version'])
                ->update(['stock' => $data['stock'], 'version' => $data['version'] + 1, 'updated_at' => now()]);
            abort_if($updated !== 1, 409, 'Variant changed; reload before editing.');
            if ((int) $data['stock'] !== $variant->stock) {
                $this->audit($id, $request->user()->id, $variant->stock, (int) $data['stock'], $data['reason']);
            }

            return response()->json($this->present($variant->refresh(), AdminTranslationService::map('variant', [$id])[$id] ?? []));
        });
    }

    private function lockDesignerProduct(Variant $variant): ?Product
    {
        $product = Product::withTrashed()->where('product_model_id', $variant->product_model_id)
            ->whereNotNull('review_status')->lockForUpdate()->first();
        abort_if($product?->trashed(), 404);

        return $product;
    }

    public function history(int $id){Variant::findOrFail($id);return response()->json(DB::table('inventory_changes as c')->leftJoin('users as u','u.id','=','c.actor_id')->where('c.variant_id',$id)->orderByDesc('c.id')->select('c.*','u.first_name','u.last_name','u.email')->get());}

    private function validateInput(Request $request,?int $id=null):array
    {
        $rules=['product_model_id'=>[$id===null?'required':'prohibited','integer','exists:product_models,id'],'sku'=>['required','string','max:255',Rule::unique('catalog_variants')->ignore($id)],'price_toman'=>['required','integer','min:0','max:9007199254740991'],'stock'=>[$id===null?'required':'prohibited','integer','min:0','max:2147483647'],'is_active'=>['required','boolean'],'reason'=>[$id===null?'required':'prohibited','string','max:500'],'version'=>[$id===null?'prohibited':'required','integer','min:1'],'translations'=>['required','array']];
        if ($id === null) {
            $rules['product_model_id'] = ['required', 'integer', Rule::exists('product_models', 'id')->where('studio_generated', 0)];
        }
        foreach(AdminTranslationService::languages() as $language){$c=$language->code;$rules["translations.$c"]=['required','array'];foreach(['color','size','model']as$f)$rules["translations.$c.$f"]=['nullable','string','max:255',function($a,$v,$fail){if($v!==null&&preg_match('/<\s*script\b|javascript\s*:|on\w+\s*=/iu',(string)$v))$fail("The $a field contains unsafe content.");}];}
        return $request->validate($rules);
    }

    private function saveTranslations(int$id,array$translations):void{foreach(AdminTranslationService::languages()as$language){$c=$language->code;$t=$translations[$c]??[];$values=array_map(fn($v)=>$v===null?null:trim((string)$v),['color'=>$t['color']??null,'size'=>$t['size']??null,'model'=>$t['model']??null]);if(collect($values)->filter(fn($v)=>$v!=='')->isEmpty()){ContentTranslation::where('variant_id',$id)->where('locale',$c)->delete();continue;}ContentTranslation::firstOrNew(['variant_id'=>$id,'locale'=>$c],['status'=>'published'])->fill(array_merge(['entity_type'=>'variant'], $values))->save();}}
    private function present(Variant$v,array$translations):array{return['id'=>$v->id,'product_model_id'=>$v->product_model_id,'sku'=>$v->sku,'price_toman'=>(int)$v->price_toman,'stock'=>(int)$v->stock,'is_active'=>(bool)$v->is_active,'version'=>(int)$v->version,'translations'=>$translations,'updated_at'=>$v->updated_at];}
    private function audit(int$id,int$actor,int$before,int$after,string$reason):void{DB::table('inventory_changes')->insert(['variant_id'=>$id,'actor_id'=>$actor,'before'=>$before,'after'=>$after,'delta'=>$after-$before,'reason'=>$reason,'created_at'=>now(),'updated_at'=>now()]);}
}
