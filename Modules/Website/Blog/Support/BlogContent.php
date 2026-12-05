<?php

namespace Modules\Website\Blog\Support;

use Dom\Element;
use Dom\HTMLDocument;
use Dom\Node;
use Dom\Text;

final class BlogContent
{
    private const HEADINGS = ['h2', 'h3', 'h4', 'h5', 'h6'];
    private const TAGS = [
        'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'sub', 'sup', 'mark', 'span',
        'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'pre', 'code',
        'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', ...self::HEADINGS,
    ];

    public static function render(?string $html): array
    {
        $toc = [];
        if ($html === null || trim($html) === '') {
            return ['html' => $html, 'toc' => $toc];
        }

        $document = HTMLDocument::createFromString($html, LIBXML_NOERROR, 'UTF-8');
        $used = [];
        $html = self::children($document->body, $toc, $used);

        return ['html' => $html, 'toc' => $toc];
    }

    private static function children(Node $node, array &$toc, array &$used): string
    {
        $html = '';
        foreach ($node->childNodes as $child) {
            if ($child instanceof Text) {
                $html .= self::escape($child->textContent);
            } elseif ($child instanceof Element && $child->namespaceURI === 'http://www.w3.org/1999/xhtml') {
                $html .= self::element($child, $toc, $used);
            }
        }

        return $html;
    }

    private static function element(Element $element, array &$toc, array &$used): string
    {
        $tag = $element->localName;
        if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript'], true)) {
            return '';
        }
        $tag = $tag === 'h1' ? 'h2' : $tag;
        $attributes = self::attributes($element, $tag);
        $content = self::children($element, $toc, $used);
        if (in_array($tag, self::HEADINGS, true)) {
            $label = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($content), ENT_QUOTES, 'UTF-8')));
            $base = $element->getAttribute('id') ?? '';
            if (!preg_match('/\Ablog-[\pL\pN_-]+\z/u', $base)) {
                $base = 'blog-'.(trim(preg_replace('/[^\pL\pN]+/u', '-', mb_strtolower($label)), '-') ?: 'section');
            }
            $id = $base;
            for ($suffix = 2; isset($used[$id]); $suffix++) {
                $id = "$base-$suffix";
            }
            $used[$id] = true;
            $attributes['id'] = $id;
            if ($label !== '') {
                $toc[] = ['id' => $id, 'text' => $label, 'level' => (int) $tag[1]];
            }
        }
        if (!in_array($tag, self::TAGS, true)) {
            return $content;
        }
        if ($tag === 'img' && !isset($attributes['src'])) {
            return '';
        }
        $opening = '<'.$tag;
        foreach ($attributes as $name => $value) {
            $opening .= ' '.$name.'="'.self::escape($value).'"';
        }
        $opening .= '>';

        return in_array($tag, ['img', 'br', 'hr'], true) ? $opening : "$opening$content</$tag>";
    }

    private static function attributes(Element $element, string $tag): array
    {
        $attributes = [];
        $direction = $element->getAttribute('dir');
        if (in_array($direction, ['rtl', 'ltr', 'auto'], true)) {
            $attributes['dir'] = $direction;
        }
        if ($tag === 'a') {
            $href = $element->getAttribute('href') ?? '';
            if (self::safeUrl($href, true)) {
                $attributes['href'] = $href;
                $attributes['rel'] = 'noopener noreferrer';
                $target = $element->getAttribute('target');
                if (in_array($target, ['_blank', '_self'], true)) {
                    $attributes['target'] = $target;
                }
            }
        } elseif ($tag === 'img') {
            $src = $element->getAttribute('src') ?? '';
            if (self::safeUrl($src, false)) {
                $attributes += ['src' => $src, 'alt' => $element->getAttribute('alt') ?? '', 'loading' => 'lazy'];
            }
        }
        $numeric = match ($tag) {
            'th', 'td' => ['colspan', 'rowspan'],
            'img' => ['width', 'height'],
            'ol' => ['start'],
            default => [],
        };
        foreach ($numeric as $name) {
            $value = $element->getAttribute($name);
            if ($value !== null && preg_match('/\A[1-9][0-9]{0,3}\z/', $value)) {
                $attributes[$name] = $value;
            }
        }
        $style = $element->getAttribute('style') ?? '';
        if ($tag === 'span' && preg_match('/(?:^|;)\s*color\s*:\s*(#[a-f0-9]{3}(?:[a-f0-9]{3})?|rgba?\([0-9., %]+\))\s*(?:;|$)/i', $style, $color)) {
            $attributes['style'] = 'color: '.$color[1];
        }
        if (in_array($tag, ['p', 'blockquote', ...self::HEADINGS], true)
            && preg_match('/(?:^|;)\s*text-align\s*:\s*(left|right|center|justify|start|end)\s*(?:;|$)/i', $style, $alignment)) {
            $attributes['style'] = 'text-align: '.$alignment[1];
        }

        return $attributes;
    }

    private static function safeUrl(string $url, bool $isLink): bool
    {
        $prefix = $isLink ? '(?:https?://|mailto:|tel:|/(?!/)|#)' : '(?:https?://|/(?!/))';

        return preg_match('~\A'.$prefix.'[^\x00-\x20\x7f\\\\]*\z~i', $url) === 1;
    }

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
