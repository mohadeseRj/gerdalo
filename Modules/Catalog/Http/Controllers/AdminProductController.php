<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\ContentTranslation;
use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\{Product, ProductModel};
use Modules\Catalog\Services\{AdminTranslationService, CatalogHtmlSanitizer};

class AdminProductController
{
    public function index(Request $request)
    {
        $data=$request->validate(['page'=>['sometimes','integer','min:1'],'per_page'=>['sometimes','integer','min:1','max:100'],'search'=>['sometimes','string','max:200'],'category_id'=>['sometimes','integer','exists:catalog_categories,id'],'status'=>['sometimes',Rule::in(['draft','published','inactive'])]]);
        $query=Product::query()->leftJoin('product_models as pm','pm.id','=','products.product_model_id')->select('products.*','pm.category_id');
        if(isset($data['category_id']))$query->where('pm.category_id',$data['category_id']);
        if(isset($data['status']))$query->where('products.status',$data['status']);
        if(isset($data['search'])){$term='%'.str_replace(['!','%','_'],['!!','!%','!_'],trim($data['search'])).'%';$query->where(function($q)use($term){$q->where('products.name','like',$term)->orWhereExists(fn($s)=>$s->selectRaw('1')->from('content_translations as t')->whereColumn('t.product_id','products.id')->whereRaw("(t.title LIKE ? ESCAPE '!' OR t.slug LIKE ? ESCAPE '!')",[$term,$term]));});}
        $page=$query->orderByDesc('products.id')->paginate($data['per_page']??20);
        $map=AdminTranslationService::map('product',$page->getCollection()->pluck('id')->all());
        $page->through(fn($p)=>$this->present($p,$map[$p->id]??[]));
        return response()->json(['languages'=>AdminTranslationService::languages(),'categories'=>$this->categories(),'products'=>$page]);
    }

    public function show(int $id)
    {
        $product=Product::query()->leftJoin('product_models as pm','pm.id','=','products.product_model_id')->select('products.*','pm.category_id')->findOrFail($id);
        return response()->json(['languages'=>AdminTranslationService::languages(),'categories'=>$this->categories(),'product'=>$this->present($product,AdminTranslationService::map('product',[$id])[$id]??[])]);
    }

    public function store(Request $request){$data=$this->validate($request);return DB::transaction(function()use($data){$default=$data['translations'][Language::defaultCode()];$model=ProductModel::create(['category_id'=>$data['category_id'],'name'=>$default['title'],'slug'=>AdminTranslationService::normalizeSlug($default['slug'])]);$product=Product::create($this->legacy($data,$model->id));$this->saveTranslations($product->id,$data['translations']);return response()->json($this->present($product->fresh(),AdminTranslationService::map('product',[$product->id])[$product->id]??[]),201);});}

    public function update(Request $request,int $id)
    {
        $product=Product::findOrFail($id);$data=$this->validate($request,$id);
        return DB::transaction(function()use($product,$data){$default=$data['translations'][Language::defaultCode()];$updated=DB::table('products')->where('id',$product->id)->where('version',$data['version'])->update(array_merge($this->legacy($data,$product->product_model_id),['version'=>$data['version']+1,'updated_at'=>now()]));abort_if($updated!==1,409,'Product changed; reload before editing.');ProductModel::whereKey($product->product_model_id)->update(['category_id'=>$data['category_id'],'name'=>$default['title'],'slug'=>AdminTranslationService::normalizeSlug($default['slug'])]);$this->saveTranslations($product->id,$data['translations']);$fresh=Product::query()->leftJoin('product_models as pm','pm.id','=','products.product_model_id')->select('products.*','pm.category_id')->findOrFail($product->id);return response()->json($this->present($fresh,AdminTranslationService::map('product',[$fresh->id])[$fresh->id]??[]));});
    }

    private function validate(Request $request,?int $id=null):array
    {
        $languages=AdminTranslationService::languages();$default=Language::defaultCode();
        $rules=['category_id'=>['required','integer','exists:catalog_categories,id'],'base_price_toman'=>['required','integer','min:0','max:9007199254740991'],'discount_percent'=>['required','integer','between:0,100'],'status'=>['required',Rule::in(['draft','published','inactive'])],'published_at'=>['nullable','date'],'version'=>[$id?'required':'prohibited','integer','min:1'],'translations'=>['required','array']];
        foreach($languages as $language){$c=$language->code;$rules["translations.$c"]=['required','array'];$rules["translations.$c.title"]=[$c===$default?'required':'nullable','string','max:255'];$rules["translations.$c.slug"]=[$c===$default?'required':'nullable','string','max:255'];$rules["translations.$c.description"]=['nullable','string','max:20000'];}
        $validator=Validator::make($request->all(),$rules);$validator->after(function($v)use($request,$languages,$id){foreach($languages as $language){$c=$language->code;$t=$request->input("translations.$c",[]);$title=trim((string)($t['title']??''));$slug=AdminTranslationService::normalizeSlug((string)($t['slug']??''));if(($title==='')!==($slug===''))$v->errors()->add("translations.$c.slug",'Title and slug must be provided together.');if($slug!==''&&!preg_match('/^[\pL\pN]+(?:-[\pL\pN]+)*$/u',$slug))$v->errors()->add("translations.$c.slug",'The slug format is invalid.');$q=DB::table('content_translations')->where('entity_type','product')->where('locale',$c)->where('slug',$slug);if($id)$q->where('product_id','!=',$id);if($slug!==''&&$q->exists())$v->errors()->add("translations.$c.slug",'The slug has already been taken for this language.');}});$data=$validator->validate();
        foreach($languages as $language){$c=$language->code;$data['translations'][$c]['description']=CatalogHtmlSanitizer::clean($data['translations'][$c]['description']??null,"translations.$c.description");}
        if($data['status']==='published'&&empty($data['published_at']))$data['published_at']=now();
        return $data;
    }

    private function legacy(array $data,int $modelId):array{$d=$data['translations'][Language::defaultCode()];return ['product_model_id'=>$modelId,'name'=>trim($d['title']),'title'=>trim($d['title']),'slug'=>AdminTranslationService::normalizeSlug($d['slug']),'description'=>$d['description']??null,'base_price_toman'=>$data['base_price_toman'],'discount_percent'=>$data['discount_percent'],'status'=>$data['status'],'is_visible'=>$data['status']!=='inactive','published_at'=>$data['status']==='published'?$data['published_at']:null];}
    private function saveTranslations(int $id,array $translations):void{foreach(AdminTranslationService::languages() as $language){$c=$language->code;$t=$translations[$c]??[];$title=trim((string)($t['title']??''));$slug=AdminTranslationService::normalizeSlug((string)($t['slug']??''));if($title===''&&$slug===''){ContentTranslation::where('product_id',$id)->where('locale',$c)->delete();continue;}ContentTranslation::firstOrNew(['product_id'=>$id,'locale'=>$c],['status'=>'published'])->fill(['entity_type'=>'product','name'=>$title,'title'=>$title,'slug'=>$slug,'description'=>$t['description']??null])->save();}}
    private function present($p,array $translations):array{return ['id'=>(int)$p->id,'product_model_id'=>(int)$p->product_model_id,'category_id'=>(int)$p->category_id,'base_price_toman'=>(int)$p->base_price_toman,'discount_percent'=>(int)$p->discount_percent,'status'=>$p->status,'published_at'=>$p->published_at,'version'=>(int)$p->version,'translations'=>$translations,'created_at'=>$p->created_at,'updated_at'=>$p->updated_at];}
    private function categories():array{$items=DB::table('catalog_categories')->where('is_active',true)->orderBy('position')->orderBy('id')->get();$map=AdminTranslationService::map('category',$items->pluck('id')->all());return $items->map(fn($c)=>['id'=>$c->id,'translations'=>$map[$c->id]??[]])->all();}
}
