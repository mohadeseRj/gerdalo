<?php

namespace Modules\Users\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Media\Models\Media;

final class PublicDesignerCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $html = CatalogHtmlSanitizer::forDisplay($this->description);
        $blocks = preg_replace('~<(?:br|/p|/li|/h[234]|/blockquote)>~', ' ', $html ?? '');
        $plain = html_entity_decode(strip_tags($blocks), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $summary = trim(preg_replace('/\s+/u', ' ', $plain));
        $avatar = $this->avatar_path
            ? new Media(['disk' => $this->avatar_disk, 'path' => $this->avatar_path])
            : null;

        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'avatar_url' => $avatar?->url,
            'bio_summary' => $summary !== '' ? Str::limit($summary, 140, '…') : null,
            'products_count' => (int) $this->products_count,
            'specialties' => $this->when(isset($this->artist_specialties), fn () => json_decode($this->artist_specialties, true)),
        ];
    }
}
