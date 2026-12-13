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
        $translations['fa'] ??= ['name' => trim($owner->first_name.' '.$owner->last_name), 'status' => 'draft'];
        $fields = array_flip(['name', 'slug', 'description', 'status', 'published_at']);

        return [
            'version' => $owner->designer_profile_version,
            'phone' => $owner->phone,
            'avatar' => $owner->getAvatarForApi(),
            'translations' => array_map(function (array $translation) use ($fields) {
                $translation['description'] = CatalogHtmlSanitizer::forDisplay($translation['description'] ?? null);

                return array_intersect_key($translation, $fields);
            }, $translations),
        ];
    }
}
