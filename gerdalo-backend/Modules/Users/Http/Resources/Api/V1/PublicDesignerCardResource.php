<?php

namespace Modules\Users\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Users\Services\DesignerDirectory;

/** A card of the directory and of the designer guide (F-074, F-431): no sales, income or contact data. */
final class PublicDesignerCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'avatar_url' => DesignerDirectory::avatarUrl($this->avatar_path, $this->avatar_disk),
            'specialties' => array_slice((array) json_decode($this->artist_specialties ?? '[]', true), 0, 2),
            'designs_count' => (int) $this->designs_count,
            'products_count' => (int) $this->products_count,
            'samples' => $this->samples,
        ];
    }
}
