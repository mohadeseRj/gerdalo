<?php

namespace Modules\Catalog\Models;

use App\Models\ContentTranslation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;
use Modules\Catalog\Models\Concerns\BelongsToDesigner;
use Modules\Users\Models\User;

abstract class CatalogTaxonomy extends Model
{
    use BelongsToDesigner, SoftDeletes;

    protected $guarded = ['id', 'scope_id'];

    protected $casts = ['is_active' => 'boolean', 'is_blocked' => 'boolean', 'version' => 'integer'];

    public const TYPE = '';

    public static function forType(string $type): self
    {
        return match ($type) {
            'collection' => new CatalogCollection,
            'tag' => new CatalogTag,
        };
    }

    protected static function booted(): void
    {
        static::saving(fn (self $entry) => $entry->scope_id = $entry->designer_id ?? 0);
    }

    public function designer(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function translations(): HasMany
    {
        return $this->hasMany(ContentTranslation::class, static::TYPE.'_id')
            ->withAttributes(['entity_type' => static::TYPE, 'slug_scope' => $this->scope_id ?? 0], asConditions: false);
    }

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'catalog_'.static::TYPE.'_product', static::TYPE.'_id');
    }

    public function translationMap(Collection $translations): array
    {
        return $translations->mapWithKeys(fn ($row) => [$row->locale => [
            'name' => $row->name, 'slug' => $row->slug, 'description' => $row->description,
            'status' => $row->status, 'published_at' => $row->getRawOriginal('published_at'),
        ]])->all();
    }
}
