<?php

namespace Modules\Website\Pages\Services;

use Illuminate\Support\Facades\DB;

/** Draft/published content of the home page and the footer. Blank translations fall back to the default language. */
final class SiteContent
{
    public const KEYS = ['home', 'footer', 'product', 'designers'];
    public const MEDIA = '#^(/images/homepage/[^/\\\\]+\.webp|/api/v1/site-media/[a-f0-9-]{36}\.webp)$#D';

    public static function row(string $key): array
    {
        abort_unless(in_array($key, self::KEYS, true), 404);
        $row = DB::table('site_contents')->where('key', $key)->first();
        abort_unless($row, 404);

        return ['draft' => json_decode($row->draft, true), 'published' => json_decode($row->published, true),
            'version' => (int) $row->version, 'published_at' => $row->published_at];
    }

    public static function localize(mixed $value, string $locale, string $default): mixed
    {
        if (!is_array($value)) return $value;
        if (isset($value['fa']) || array_key_exists('fa', $value)) {
            return trim((string) ($value[$locale] ?? '')) !== '' ? $value[$locale] : (string) ($value[$default] ?? '');
        }

        return array_map(fn ($item) => self::localize($item, $locale, $default), $value);
    }

    public static function rules(string $key): array
    {
        $rules = [];
        $text = function (string $field, int $max = 300, bool $required = true) use (&$rules) {
            $rules[$field] = 'required|array:fa,en';
            $rules["$field.fa"] = ($required ? 'required' : 'nullable')."|string|max:$max";
            $rules["$field.en"] = "nullable|string|max:$max";
        };
        $media = ['string', 'regex:'.self::MEDIA];

        if ($key === 'designers') {
            $text('content.subtitle', 200);
            $text('content.invitation.title');
            $text('content.invitation.description', 600);
            $text('content.invitation.cta', 60);

            return $rules;
        }

        if ($key === 'footer') {
            $text('content.description', 600);
            $rules['content.social'] = 'required|array:instagram,facebook,linkedin,x,bale,eitaa,rubika,telegram';
            $rules['content.badges'] = 'required|array:enamad,samandehi';
            foreach (['social.instagram', 'social.bale', 'social.eitaa', 'social.rubika', 'social.telegram', 'social.facebook', 'social.linkedin', 'social.x', 'badges.enamad', 'badges.samandehi'] as $field) {
                $rules["content.$field"] = 'nullable|string|url:https|max:500';
            }

            return $rules;
        }

        if ($key === 'product') {
            foreach (['benefits', 'shipping'] as $list) {
                $rules["content.$list"] = 'present|array|max:8';
                $text("content.$list.*", 120);
            }
            // A benefit about the artist belongs to ready designs, not to a blank product (F-168).
            $rules['content.benefits.*'] = 'required|array:fa,en,ready_only';
            $rules['content.benefits.*.ready_only'] = 'sometimes|boolean';
            $rules['content.print_guide'] = 'sometimes|array:fa,en';
            $rules['content.print_guide.fa'] = $rules['content.print_guide.en'] = 'nullable|string|max:3000';

            return $rules;
        }

        foreach (['eyebrow', 'titleLine1', 'titleAccent', 'speechBubble', 'imageAlt'] as $field) $text("content.hero.$field");
        $rules['content.hero.slides'] = 'required|array|min:1|max:12';
        $rules['content.hero.slides.*'] = array_merge(['required'], $media);
        $rules['content.hero.benefits'] = 'required|array|size:3';
        $text('content.hero.benefits.*');
        $rules['content.steps'] = 'required|array|size:3';
        $text('content.steps.*');
        $text('content.invitation.title');
        $text('content.invitation.description', 600);
        $text('content.invitation.cta', 60);
        $rules['content.invitation.image'] = array_merge(['nullable'], $media);
        foreach (['designs', 'products'] as $list) {
            $rules["content.studio.$list"] = 'present|array|max:20';
            $rules["content.studio.$list.*.id"] = 'required|string|distinct|regex:/^[a-z0-9-]{1,40}$/';
            $rules["content.studio.$list.*.image"] = array_merge(['required'], $media);
            $text("content.studio.$list.*.name", 80);
        }
        foreach (['x', 'y', 'size'] as $field) $rules["content.studio.products.*.$field"] = 'required|integer|between:5,95';
        $rules['content.featured'] = 'present|array|max:12';
        $rules['content.featured.*'] = 'integer|min:1|distinct';

        return $rules;
    }

    /** The content that was built into the storefront before it became manageable. */
    public static function defaults(string $key): array
    {
        $t = fn (string $fa, string $en) => ['fa' => $fa, 'en' => $en];
        if ($key === 'designers') {
            return ['subtitle' => $t('طراح دلخواهت را پیدا کن و کارهایش را ببین.', 'Find a designer you like and see their work.'),
                'invitation' => ['title' => $t('تو هم طراحی؟', 'Are you a designer too?'),
                    'description' => $t('طرحت را روی محصولات بگذار و از فروشش درآمد بگیر.', 'Put your designs on products and earn from every sale.'),
                    'cta' => $t('طراح شو', 'Become a designer')]];
        }
        if ($key === 'footer') {
            $words = fn (string $locale) => self::dictionary($locale);

            return ['description' => $t($words('fa')['footer'], $words('en')['footer']),
                'social' => ['bale' => null, 'eitaa' => null, 'rubika' => null, 'telegram' => null, 'instagram' => 'https://www.instagram.com/gerdalo', 'facebook' => 'https://www.facebook.com/gerdalo',
                    'linkedin' => 'https://www.linkedin.com/company/gerdalo', 'x' => 'https://x.com/gerdalo'],
                'badges' => ['enamad' => null, 'samandehi' => null]];
        }
        if ($key === 'product') {
            return ['benefits' => [$t('مخصوص تو چاپ می‌شه', 'Printed just for you'), $t('حمایت از هنرمند', 'Supports the artist') + ['ready_only' => true]],
                'shipping' => [$t('پست', 'Post'), $t('پیک', 'Courier')], 'print_guide' => $t('', '')];
        }
        $image = fn (string $name) => "/images/homepage/$name.webp";

        return [
            'hero' => [
                'slides' => array_map($image, ['sunflower-collection-in-golden-light', 'modern-abstract-desk-accessories',
                    'kawaii-pastel-celestial-stationery-set', 'stay-simple-drinkware-collection',
                    'retro-smiley-accessories-display', 'celestial-dreams-home-decor-collection']),
                'eyebrow' => $t('برای شبیه خودت بودن', 'Your taste, your style'),
                'titleLine1' => $t('زندگیت رو همون‌طور که دوست داری', 'Create and sell'),
                'titleAccent' => $t('دیزاین کن', 'custom products'),
                'benefits' => [
                    $t('از میان محصولات متنوع و طرح‌های اصیل انتخاب کنید.', 'Discover a wide range of products and original designs.'),
                    $t('هر محصول به‌صورت اختصاصی برای سفارش شما چاپ می‌شود.', 'Each product is printed to order for you.'),
                    $t('با خرید شما، حق‌الامتیاز به طراح اثر می‌رسد.', 'Your purchase earns the artist a royalty.'),
                ],
                'speechBubble' => $t("همه‌ش یه حال‌وهوا\nهمه‌ش خود تو!", "One vibe.\nAll you!"),
                'imageAlt' => $t('کیف، قاب موبایل و ماگ با طرح گل زرد', 'Tote bag, phone case, and mug with a yellow flower print'),
            ],
            'steps' => [
                $t('محصولت رو انتخاب کن', 'Pick your product'),
                $t('طرحت رو بساز یا انتخاب کن', 'Create or choose your design'),
                $t('محصول اختصاصیت رو بفروش', 'Sell your own product'),
            ],
            'invitation' => [
                'image' => null,
                'title' => $t('طرح‌هایتان را در گردالو بفروشید', 'Sell your designs on Gerdalo'),
                'description' => $t('آثار خود را روی محصولات ارائه کنید و از طریق فروشگاه اختصاصی‌تان به دست خریداران برسانید.',
                    'Put your artwork on products and offer them to shoppers through your own storefront.'),
                'cta' => $t('طراح شو', 'Become a designer'),
            ],
            'studio' => [
                'designs' => [
                    ['id' => 'peony', 'image' => $image('Blush Peony and Rose Bouquet'), 'name' => $t('دسته گل صدفی', 'Blush Peony')],
                    ['id' => 'marble', 'image' => $image('Cracked Gold Marble Bust Collage'), 'name' => $t('مرمر طلایی', 'Gold Marble')],
                    ['id' => 'sticker', 'image' => $image('Good Things Ahead Sticker'), 'name' => $t('چیزهای خوب در راه', 'Good things ahead')],
                    ['id' => 'butterfly', 'image' => $image('Symmetrical Monarch Butterfly Sticker'), 'name' => $t('پروانه مونارک', 'Monarch butterfly')],
                ],
                'products' => array_map(fn (array $p) => ['id' => $p[0], 'image' => $image($p[1]), 'name' => $t($p[2], $p[3]),
                    'x' => $p[4], 'y' => $p[5], 'size' => $p[6]], [
                    ['mug', 'Glossy White Ceramic Coffee Mug', 'ماگ سرامیکی', 'Ceramic mug', 37, 48, 38],
                    ['tshirt', 'White crew-neck T-shirt on transparent background', 'تیشرت سفید', 'White T-shirt', 50, 50, 42],
                    ['phone', 'Minimalist White Smartphone Case Mockup', 'قاب گوشی', 'Phone case', 50, 52, 36],
                    ['tote', 'White Canvas Tote Bag Mockup', 'ساک پارچه‌ای', 'Tote bag', 50, 68, 40],
                    ['sweatshirt', 'White Crewneck Sweatshirt Mockup', 'هودی سفید', 'White Sweatshirt', 50, 44, 40],
                ]),
            ],
            'featured' => [],
        ];
    }

    private static function dictionary(string $locale): array
    {
        return $locale === 'fa'
            ? ['footer' => 'گردالو سازندگان و خریداران را با محصولات منتخب، داستان‌های خواندنی و تجربه خرید ساده به هم وصل می‌کند — شفاف، قابل اعتماد و آماده کشف روزمره.']
            : ['footer' => 'Gerdalo connects makers and buyers with curated products, thoughtful stories, and a simple shopping experience — built for clarity, trust, and everyday discovery.'];
    }
}
