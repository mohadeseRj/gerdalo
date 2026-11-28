<?php
namespace App\Services;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class ContentLocale {
    public function __construct(public string $locale, public string $default) {}
    public static function fromRequest(Request $request): self {
        $languages = DB::table('languages')->crossJoin('language_settings')->where('languages.is_active',true)
            ->select('languages.code','language_settings.default_code')->get();
        $default = $languages->first()?->default_code;
        abort_unless($default,503);
        $locale=$request->query->has('locale') ? $request->query('locale') : $default;
        abort_unless(is_string($locale) && $languages->contains('code',$locale),404);
        return new self($locale,$default);
    }
    public function join($query, string $type, string $owner, string $alias): void {
        foreach (['r'=>$this->locale,'d'=>$this->default] as $suffix=>$locale) {
            $query->leftJoin('content_translations as '.$alias.$suffix, function ($join) use ($type,$owner,$alias,$suffix,$locale) {
                $join->on($alias.$suffix.'.'.$type.'_id','=',$owner)->where($alias.$suffix.'.locale',$locale);
            });
        }
    }
    public function field(string $alias, string $field, string $legacy): string {
        return "COALESCE({$alias}r.$field, {$alias}d.$field, $legacy)";
    }
    public function select($query, string $alias, array $fields): void {
        $missing=[];
        foreach ($fields as $field=>[$legacy,$output]) {
            $value=$this->field($alias,$field,$legacy);
            $query->selectRaw("$value AS $output");
            $missing[]="({$alias}r.$field IS NULL AND $value IS NOT NULL)";
        }
        $flag=$this->locale === $this->default ? '0' : 'CASE WHEN '.implode(' OR ',$missing).' THEN 1 ELSE 0 END';
        $query->selectRaw("$flag AS {$alias}_fallback");
    }
    public function present($row): object {
        $fallback=false;
        foreach (array_keys((array)$row) as $key) if (str_ends_with($key,'_fallback')) { $fallback=$fallback || (bool)$row->$key; unset($row->$key); }
        $row->locale=$this->locale; $row->fallback_locale=$this->default; $row->translation_fallback=$fallback;
        return $row;
    }
}
