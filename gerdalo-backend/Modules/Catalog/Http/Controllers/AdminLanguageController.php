<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\CatalogFilterSettings;

class AdminLanguageController
{
    public function __construct(private readonly CatalogFilterSettings $filterSettings) {}

    public function index() { return response()->json($this->all()); }

    public function store(Request $request)
    {
        $data=$this->validate($request);
        $language=Language::create($data);
        if ($request->boolean('is_default')) Language::makeDefault($language->code);
        return response()->json($this->one($language->code), 201);
    }

    public function update(Request $request, string $code)
    {
        $language=Language::findOrFail($code);
        $data=$this->validate($request, $code);
        if (array_key_exists('is_default',$request->all()) && !$request->boolean('is_default') && $language->is_default) abort(422, 'Choose another default language first.');
        if ($language->is_default && !$data['is_active']) abort(422, 'Default language cannot be disabled.');
        return DB::transaction(function () use ($language,$data,$request,$code) {
            $filterRevision = $this->filterSettings->activeRevision(true);
            $newCode=$data['code'];
            if ($newCode === $code) {
                $language->fill($data)->save();
            } else {
                DB::table('languages')->insert(['code'=>$newCode,'name'=>$data['name'],'direction'=>$data['direction'],'is_active'=>$data['is_active'],'position'=>$data['position']]);
                DB::table('content_translations')->where('locale',$code)->update(['locale'=>$newCode]);
                DB::table('catalog_raw_model_translations')->where('locale', $code)->update(['locale' => $newCode]);
                if ($filterRevision !== null) {
                    $changed = DB::table('catalog_filter_translations')->where('locale', $code)->update(['locale' => $newCode]);
                    $changed += DB::table('catalog_filter_option_translations')->where('locale', $code)->update(['locale' => $newCode]);
                    if ($changed > 0) {
                        DB::table('catalog_filter_revisions')->where('id', 1)->increment('version');
                    }
                }
                if ($language->is_default) DB::table('language_settings')->where('id',1)->update(['default_code'=>$newCode]);
                DB::table('languages')->where('code',$code)->delete();
            }
            if ($request->boolean('is_default')) Language::makeDefault($newCode);
            return response()->json($this->one($newCode));
        });
    }

    public function setDefault(string $code) { Language::makeDefault($code); return response()->json($this->one($code)); }

    public function destroy(string $code)
    {
        return DB::transaction(function () use ($code) {
            $filterRevision = $this->filterSettings->activeRevision(true);
            $language = Language::findOrFail($code);
            abort_if($language->is_default, 422, 'Default language cannot be deleted.');
            abort_if(DB::table('content_translations')->where('locale', $code)->exists()
                || DB::table('catalog_raw_model_translations')->where('locale', $code)->exists(), 409, 'Language has content translations.');
            if ($filterRevision !== null) {
                abort_if(
                    DB::table('catalog_filter_translations')->where('locale', $code)->exists()
                    || DB::table('catalog_filter_option_translations')->where('locale', $code)->exists(),
                    409,
                    'Language has filter translations.',
                );
            }
            $language->delete();

            return response()->noContent();
        });
    }

    private function validate(Request $request, ?string $current=null): array
    {
        return $request->validate([
            'code'=>['required','string','max:10','regex:/^[a-z]{2,3}(?:-[A-Z]{2})?$/',Rule::unique('languages','code')->ignore($current,'code')],
            'name'=>['required','string','max:255','not_regex:/<\s*script\b/iu'],
            'direction'=>['required',Rule::in(['rtl','ltr'])],
            'is_active'=>['required','boolean'], 'is_default'=>['sometimes','boolean'],
            'position'=>['required','integer','min:0','max:2147483647'],
        ]);
    }

    private function all() { return DB::table('languages')->crossJoin('language_settings')->select('languages.*')->selectRaw('languages.code = language_settings.default_code AS is_default')->orderBy('position')->orderBy('code')->get()->map(fn ($row) => $this->cast($row)); }
    private function one(string $code) { return $this->cast(DB::table('languages')->crossJoin('language_settings')->where('languages.code',$code)->select('languages.*')->selectRaw('languages.code = language_settings.default_code AS is_default')->firstOrFail()); }
    private function cast(object $row): object { $row->is_active=(bool)$row->is_active; $row->is_default=(bool)$row->is_default; $row->position=(int)$row->position; return $row; }
}
