<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Modules\Catalog\Services\CatalogFilterBackfill;
use Tests\TestCase;

final class CatalogCategoryFacetsTest extends TestCase
{
    use RefreshDatabase;

    public function test_category_scopes_the_facets_and_counts_public_products_before_pagination(): void
    {
        $fixture = $this->fixture();
        $general = $this->listing(['locale' => 'en', 'filters' => ['material' => ['ceramic']]])
            ->assertJsonPath('total', 4)->json('facets');
        $this->assertSame(['category_id', 'type'], array_column($general, 'key'));
        $this->assertSame([3, 1], array_column($general[0]['options'], 'count'));

        $mugs = $this->listing(['locale' => 'en', 'category_id' => $fixture['mugs'], 'per_page' => 1])
            ->assertJsonPath('total', 3)->assertJsonCount(1, 'data')->json('facets');
        $fields = array_column($mugs, null, 'key');
        $this->assertSame(['category_id', 'type', 'color', 'size', 'material', 'washable', 'capacity'], array_keys($fields));
        $this->assertSame(['min' => '300', 'max' => '500'], $fields['capacity']['range']);
        $this->assertSame(['ceramic' => 1, 'cotton' => 1, 'glass' => 1], array_column($fields['material']['options'], 'count', 'value'));
        $this->assertSame(['palette:red' => 2, 'palette:blue' => 2], array_column($fields['color']['options'], 'count', 'value'));
        $this->assertSame([1 => 2, 0 => 1], array_column($fields['washable']['options'], 'count', 'value'));

        $shirts = $this->listing(['locale' => 'fa', 'category_id' => $fixture['shirts'], 'filters' => ['material' => ['ceramic']]])
            ->assertJsonPath('total', 1)->json('facets');
        $this->assertSame(['category_id', 'type', 'neckline'], array_column($shirts, 'key'));
        $this->assertSame(['value' => 'crew', 'label' => 'گرد', 'count' => 1], $shirts[2]['options'][0]);
    }

    public function test_facets_use_or_within_a_field_and_and_between_fields_on_the_same_variant(): void
    {
        $fixture = $this->fixture();
        $query = ['locale' => 'en', 'category_id' => $fixture['mugs']];
        $this->listing($query + ['filters' => ['material' => ['ceramic', 'cotton']]])->assertJsonPath('total', 2);
        $this->listing($query + ['filters' => ['material' => ['ceramic', 'cotton'], 'washable' => ['0']]])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $fixture['beta']);
        $this->listing($query + ['filters' => ['washable' => ['0', '1'], 'capacity' => '۳۰۰:٣٥٠']])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $fixture['alpha']);

        $result = $this->listing($query + ['filters' => ['color' => ['palette:blue'], 'size' => ['m']]])
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $fixture['beta']);
        $fields = array_column($result->json('facets'), null, 'key');
        $this->assertSame(['palette:red' => 1, 'palette:blue' => 1], array_column($fields['color']['options'], 'count', 'value'));
        $this->assertSame(['m' => 1, 's' => 1], array_column($fields['size']['options'], 'count', 'value'));
        $this->assertSame(['cotton' => 1], array_column($fields['material']['options'], 'count', 'value'));
        $this->listing($query + ['filters' => ['color' => ['palette:red', 'palette:blue'], 'size' => ['m']]])
            ->assertJsonPath('total', 2);

        $empty = $this->listing($query + ['filters' => ['color' => ['palette:blue'], 'size' => ['l']]])->assertJsonPath('total', 0);
        $this->assertSame(['palette:red'], array_column(array_column($empty->json('facets'), null, 'key')['color']['options'], 'value'));
        $this->getJson('/api/v1/products?'.http_build_query($query + ['category_filters' => 1, 'filters' => ['capacity' => '500:300']]))
            ->assertUnprocessable()->assertJsonValidationErrors('filters.capacity');
    }

    public function test_search_stock_and_discount_use_the_same_product_base_for_counts(): void
    {
        $fixture = $this->fixture();
        $query = ['locale' => 'en', 'category_id' => $fixture['mugs']];
        foreach ([
            ['q' => 'Alpha'],
            ['discounted' => 1, 'purchasable' => 1],
        ] as $restrictions) {
            $fields = array_column($this->listing($query + $restrictions)->assertJsonPath('total', 1)->json('facets'), null, 'key');
            $this->assertSame(['ceramic' => 1], array_column($fields['material']['options'], 'count', 'value'));
            $this->assertSame(['palette:red' => 1, 'palette:blue' => 1], array_column($fields['color']['options'], 'count', 'value'));
        }
    }

    private function listing(array $params): TestResponse
    {
        return $this->getJson('/api/v1/products?'.http_build_query(['category_filters' => 1] + $params))->assertOk();
    }

    private function fixture(): array
    {
        $mugs = $this->category('mugs', 'ماگ');
        $shirts = $this->category('shirts', 'تی‌شرت');
        $this->assertSame('activated', (new CatalogFilterBackfill)->run(true, true)['status']);
        $material = $this->filter($mugs, 'material', 'multi_select', 'جنس', 4);
        $washable = $this->filter($mugs, 'washable', 'boolean', 'قابل شست‌وشو', 5);
        $capacity = $this->filter($mugs, 'capacity', 'numeric_range', 'ظرفیت', 6);
        $neckline = $this->filter($shirts, 'neckline', 'multi_select', 'یقه', 2);
        $alpha = $this->product($mugs, 'Alpha', [['Red', 'قرمز', 'M', 2], ['Red', 'قرمز', 'M', 2], ['Blue', 'آبی', 'S', 2]], discount: 15);
        $beta = $this->product($mugs, 'Beta', [['Blue', 'آبی', 'M', 0]]);
        $gamma = $this->product($mugs, 'Gamma', [['Red', 'قرمز', 'L', 0]], discount: 15);
        $hidden = $this->product($mugs, 'Private', [['Green', 'سبز', 'XL', 2]], visible: false);
        $draft = $this->product($mugs, 'Draft', [['Green', 'سبز', 'XL', 2]], status: 'draft');
        $shirt = $this->product($shirts, 'Tee');

        $this->option($material, 'ceramic', 'سرامیک', 0, [$alpha]);
        $this->option($material, 'cotton', 'نخ', 1, [$beta]);
        $this->option($material, 'glass', 'شیشه', 2, [$gamma]);
        $this->option($material, 'silk', 'ابریشم', 3, [$hidden, $draft]);
        $this->option($neckline, 'crew', 'گرد', 0, [$shirt]);
        foreach ([[$alpha, 300, true], [$beta, 500, false], [$gamma, 375, true], [$hidden, 999, false]] as [$product, $number, $bool]) {
            DB::table('catalog_product_filter_values')->insert([
                ['product_id' => $product, 'filter_id' => $capacity, 'number_value' => $number, 'bool_value' => null],
                ['product_id' => $product, 'filter_id' => $washable, 'number_value' => null, 'bool_value' => $bool],
            ]);
        }

        return compact('mugs', 'shirts', 'alpha', 'beta');
    }

    private function category(string $key, string $fa): int
    {
        $id = DB::table('catalog_categories')->insertGetId(['name' => $key, 'slug' => $key, 'is_active' => true]);
        $this->translate('category', $id, $key, $fa);

        return $id;
    }

    private function translate(string $type, int $id, string $en, string $fa): void
    {
        foreach (['en' => $en, 'fa' => $fa] as $locale => $name) {
            DB::table('content_translations')->insert([
                $type.'_id' => $id, 'entity_type' => $type, 'locale' => $locale,
                'name' => $name, 'slug' => strtolower($en), 'status' => 'published',
            ]);
        }
    }

    private function product(int $category, string $name, array $variants = [], int $discount = 0, bool $visible = true, string $status = 'published'): int
    {
        $model = DB::table('product_models')->insertGetId(['name' => $name, 'slug' => strtolower($name), 'category_id' => $category]);
        $id = DB::table('products')->insertGetId([
            'name' => $name, 'slug' => strtolower($name), 'is_visible' => $visible, 'status' => $status,
            'discount_percent' => $discount, 'product_model_id' => $model, 'published_at' => now()->subDay(),
        ]);
        $this->translate('product', $id, $name, $name);
        foreach ($variants as $index => [$en, $fa, $size, $stock]) {
            $variant = DB::table('catalog_variants')->insertGetId([
                'product_model_id' => $model, 'sku' => $name.'-'.$index, 'price_toman' => 2000, 'stock' => $stock, 'color' => $en, 'size' => $size,
            ]);
            foreach (['en' => $en, 'fa' => $fa] as $locale => $color) {
                DB::table('content_translations')->insert([
                    'variant_id' => $variant, 'entity_type' => 'variant', 'locale' => $locale, 'status' => 'published', 'color' => $color, 'size' => $size,
                ]);
            }
        }

        return $id;
    }

    private function filter(int $category, string $key, string $kind, string $fa, int $position): int
    {
        $id = DB::table('catalog_filters')->insertGetId(['scope' => 'product', 'source' => 'manual', 'key' => $key, 'kind' => $kind, 'position' => $position]);
        DB::table('catalog_category_filters')->insert(['category_id' => $category, 'filter_id' => $id, 'position' => $position]);
        foreach (['en' => ucfirst($key), 'fa' => $fa] as $locale => $label) {
            DB::table('catalog_filter_translations')->insert(['filter_id' => $id, 'locale' => $locale, 'label' => $label]);
        }

        return $id;
    }

    private function option(int $filter, string $key, string $fa, int $position, array $products): void
    {
        $option = DB::table('catalog_filter_options')->insertGetId(['filter_id' => $filter, 'key' => $key, 'position' => $position]);
        foreach (['en' => ucfirst($key), 'fa' => $fa] as $locale => $label) {
            DB::table('catalog_filter_option_translations')->insert(['option_id' => $option, 'locale' => $locale, 'label' => $label]);
        }
        foreach ($products as $product) {
            DB::table('catalog_product_filter_options')->insert(['filter_id' => $filter, 'option_id' => $option, 'product_id' => $product]);
        }
    }
}
