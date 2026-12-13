<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class Language extends Model {
    protected $primaryKey = 'code'; public $incrementing = false; protected $keyType = 'string'; public $timestamps = false;
    protected $fillable = ['code','name','direction','is_active','position'];
    protected $casts = ['is_active'=>'boolean','position'=>'integer'];
    protected $appends = ['is_default'];
    public function getIsDefaultAttribute(): bool { return static::defaultCode() === $this->code; }
    public static function defaultCode(): ?string { return \Illuminate\Support\Facades\DB::table('language_settings')->where('id',1)->value('default_code'); }
    public static function makeDefault(string $code): void {
        $language=static::findOrFail($code);
        if (!$language->is_active) throw new \InvalidArgumentException('Default language must be active');
        \Illuminate\Support\Facades\DB::table('language_settings')->where('id',1)->update(['default_code'=>$code]);
    }
    protected static function booted(): void {
        static::saving(function ($language) {
            if (!in_array($language->direction,['rtl','ltr'],true)) throw new \InvalidArgumentException('Invalid language settings');
            if ($language->exists && $language->code === static::defaultCode() && !$language->is_active) throw new \InvalidArgumentException('Default language is protected');
        });
        static::deleting(function ($language) { if ($language->is_default) throw new \InvalidArgumentException('Default language is protected'); });
    }
}
