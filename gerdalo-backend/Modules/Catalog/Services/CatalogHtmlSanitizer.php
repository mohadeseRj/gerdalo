<?php

namespace Modules\Catalog\Services;

use Dom\Element;
use Dom\HTMLDocument;
use Dom\Node;
use Dom\Text;
use Illuminate\Validation\ValidationException;

class CatalogHtmlSanitizer
{
    private const ALLOWED = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a'];

    public static function clean(?string $html, string $field, bool $allowLinks = true): ?string
    {
        if ($html === null || trim($html) === '') return $html;
        if (preg_match('/<\s*(script|style|iframe|object|embed|svg|math)\b|\bon\w+\s*=|(?:javascript|data)\s*:/iu', $html)) {
            throw ValidationException::withMessages([$field => ['Unsafe HTML is not allowed.']]);
        }
        return self::forDisplay($html, $allowLinks);
    }

    public static function forDisplay(?string $html, bool $allowLinks = true): ?string
    {
        if ($html === null || trim($html) === '') return null;

        $document = HTMLDocument::createFromString($html, LIBXML_NOERROR, 'UTF-8');
        $clean = trim(self::children($document->body, $allowLinks));

        return $clean === '' ? null : $clean;
    }

    private static function children(Node $node, bool $allowLinks): string
    {
        $clean = '';
        foreach ($node->childNodes as $child) {
            if ($child instanceof Text) {
                $clean .= htmlspecialchars($child->textContent, ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8');
                continue;
            }
            if (!$child instanceof Element || $child->namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;

            $tag = $child->localName;
            if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed', 'template'], true)) continue;
            if ($tag === 'br') {
                $clean .= '<br>';
                continue;
            }
            $content = self::children($child, $allowLinks);
            if (!in_array($tag, self::ALLOWED, true) || ($tag === 'a' && !$allowLinks)) {
                $clean .= $content;
                continue;
            }

            $attributes = '';
            if ($tag === 'a') {
                $href = $child->getAttribute('href') ?? '';
                if (preg_match('~\A(?:https?://|mailto:|/|\#)[^\x00-\x20\x7f\\\\]*\z~i', $href)) {
                    $attributes = ' href="'.htmlspecialchars($href, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8').'"';
                }
                $attributes .= ' rel="noopener noreferrer"';
            }
            $clean .= "<$tag$attributes>$content</$tag>";
        }

        return $clean;
    }
}
