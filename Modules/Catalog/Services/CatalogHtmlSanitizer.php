<?php

namespace Modules\Catalog\Services;

use Illuminate\Validation\ValidationException;

class CatalogHtmlSanitizer
{
    private const ALLOWED = '<p><br><strong><b><em><i><u><ul><ol><li><h2><h3><h4><blockquote><a>';

    public static function clean(?string $html, string $field): ?string
    {
        if ($html === null || trim($html) === '') return $html;
        if (preg_match('/<\s*(script|style|iframe|object|embed|svg|math)\b|\bon\w+\s*=|(?:javascript|data)\s*:/iu', $html)) {
            throw ValidationException::withMessages([$field => ['Unsafe HTML is not allowed.']]);
        }
        $clean = strip_tags($html, self::ALLOWED);
        $clean = preg_replace_callback('/<a\b([^>]*)>/iu', function ($match) {
            $href = '';
            if (preg_match('/\bhref\s*=\s*(["\'])(https?:\/\/|mailto:|\/|#)(.*?)\1/iu', $match[1], $found)) {
                $href = ' href="'.htmlspecialchars($found[2].$found[3], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8').'"';
            }
            return '<a'.$href.' rel="noopener noreferrer">';
        }, $clean);
        return trim((string) $clean);
    }
}
