<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Users\Models\User;

final class StudioWork extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];
    protected $casts = ['draft' => 'array', 'approved' => 'array', 'partners' => 'array', 'issues' => 'array',
        'revision' => 'integer', 'factor_limit' => 'integer', 'submitted_at' => 'datetime', 'opened_at' => 'datetime'];

    /** The public address is set once, at the first approval, and never changes. */
    protected static function booted(): void
    {
        static::saving(function (self $work) {
            if ($work->slug || !$work->approved || !$work->id) return;
            $title = Str::slug($work->approved['english'] ?? '') ?: trim(preg_replace('/[^\p{L}\p{N}]+/u', '-', mb_strtolower($work->name)), '-');
            $work->slug = ltrim(mb_substr($title, 0, 150).'-'.$work->id, '-');
        });
    }

    public function designer()
    {
        return $this->belongsTo(User::class);
    }

    public function products()
    {
        return DB::table('studio_work_products')->where('studio_work_id', $this->id);
    }

    public function models(): array
    {
        return $this->products()->get()->mapWithKeys(fn ($row) => [$row->product_model_id => [
            'product_id' => $row->product_id, 'customizable' => (bool) $row->customizable,
            'stopped' => (bool) $row->stopped, 'snapshot' => json_decode($row->snapshot, true),
        ]])->all();
    }

    public function scopeOwned($query, User $user)
    {
        return $query->where('designer_id', $user->id);
    }
}
