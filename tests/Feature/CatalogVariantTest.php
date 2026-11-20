<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Catalog\Models\{Category, ProductModel, Variant};
use Tests\TestCase;

class CatalogVariantTest extends TestCase
{
    use RefreshDatabase;

    public function test_variant_persists_under_model_and_rejects_invalid_amounts(): void
    {
        $category = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => 'Mug', 'slug' => 'mug']);
        $data = ['product_model_id' => $model->id, 'sku' => 'MUG-1', 'price_toman' => 120000, 'stock' => 0];
        Variant::create($data);
        $this->assertSame(120000, $model->variants()->first()->price_toman);
        foreach ([-1, 1.5, '12.5'] as $invalid) {
            try {
                Variant::create(array_replace($data, ['sku' => 'invalid', 'price_toman' => $invalid]));
                $this->fail('Invalid amount accepted');
            } catch (\InvalidArgumentException $exception) {
                $this->assertStringContainsString('price_toman', $exception->getMessage());
            }
        }
        $this->assertDatabaseCount('catalog_variants', 1);
    }
}
