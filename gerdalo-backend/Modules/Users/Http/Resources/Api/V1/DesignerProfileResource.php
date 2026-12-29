<?php

namespace Modules\Users\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Users\Models\User;

/** @mixin User */
final class DesignerProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $owner = $this->resource;

        $translations = Translations::map('designer', [$owner->id])[$owner->id] ?? [];
        $review = $request->user()?->id === $owner->id
            ? \Illuminate\Support\Facades\DB::table('designer_profile_reviews')->where('id', $owner->id)->first()
            : null;
        $proposal = json_decode($review?->proposal ?? '[]', true);
        $publishedSlug = ($translations['fa']['status'] ?? null) === 'published' ? $translations['fa']['slug'] : null;
        $translations = array_replace($translations, $proposal['translations'] ?? []);
        $translations['fa'] ??= ['name' => trim($owner->first_name.' '.$owner->last_name), 'status' => 'draft'];
        $fields = array_flip(['name', 'slug', 'description', 'status', 'published_at']);

        return [
            'review' => $review?->status,
            'reason' => $review?->reason,
            'published_slug' => $publishedSlug,
            'links' => $proposal['links'] ?? $owner->artist_links ?? [],
            'guide_consent' => (bool) $owner->guide_consent,
            'version' => $owner->designer_profile_version,
            'phone' => $owner->phone,
            'avatar' => array_key_exists('avatar_id', $proposal)
                ? (new User(['avatar_id' => $proposal['avatar_id']]))->getAvatarForApi()
                : $owner->getAvatarForApi(),
            'translations' => array_map(function (array $translation) use ($fields) {
                $translation['description'] = CatalogHtmlSanitizer::forDisplay($translation['description'] ?? null);

                return array_intersect_key($translation, $fields);
            }, $translations),
        ];
    }
}
