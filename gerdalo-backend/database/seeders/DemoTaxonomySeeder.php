<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Users\Support\DesignerAccess;

final class DemoTaxonomySeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local')) {
            throw new \RuntimeException('DemoTaxonomySeeder is allowed only in local.');
        }
        $connection = DB::connection();
        if ($connection->getDriverName() !== 'mysql'
            || !in_array($connection->getConfig('host'), ['127.0.0.1', 'localhost', '::1'], true)) {
            throw new \RuntimeException('DemoTaxonomySeeder requires local MySQL on loopback.');
        }
        DB::transaction(function () {
            $products = Product::query()->with('designer')->whereIn('slug', ['demo-product-1', 'demo-product-2', 'demo-product-6', 'demo-product-11'])
                ->get()->keyBy('slug');
            $one = $products->get('demo-product-1');
            $two = $products->get('demo-product-2');
            $disabled = $products->get('demo-product-6');
            $draft = $products->get('demo-product-11');
            if ($products->count() !== 4 || $one->designer?->designer_status !== DesignerAccess::APPROVED
                || $disabled->designer?->designer_status !== DesignerAccess::DISABLED || $draft->status !== 'draft'
                || $two->designer_id !== $one->designer_id || $draft->designer_id !== $one->designer_id) {
                throw new \RuntimeException('Seed the local demo products before adding demo collections and tags.');
            }
            if (DB::table('content_translations')->whereIn('entity_type', ['collection', 'tag'])
                ->where('slug', 'like', 'demo-taxonomy-%')->exists()) {
                throw new \RuntimeException('Demo collections or tags already exist.');
            }
            $this->create('collection', null, 'catalog', 'گزیدهٔ گردالو', 'Gerdalo selection', [$one->id, $disabled->id]);
            $this->create('collection', null, 'persian', 'کالکشن فارسی گردالو', null, [$two->id]);
            $this->create('collection', $one->designer_id, 'studio', 'منتخب استودیو', 'Studio selection', [$draft->id, $one->id, $two->id]);
            $this->create('collection', $one->designer_id, 'inactive', 'کالکشن غیرفعال استودیو', 'Inactive studio collection', [$two->id], false);
            $this->create('collection', $disabled->designer_id, 'disabled', 'کالکشن طراح غیرفعال', 'Disabled designer collection', [$disabled->id]);
            $this->create('tag', $one->designer_id, 'featured', 'منتخب طراح', 'Designer picks', [$one->id, $draft->id]);
            $this->create('tag', $one->designer_id, 'inactive', 'تگ غیرفعال', 'Inactive tag', [$two->id], false);
        });
    }

    private function create(string $type, ?int $owner, string $suffix, string $fa, ?string $en, array $products, bool $active = true): void
    {
        $entry = CatalogTaxonomy::forType($type)->newQuery()->create(['designer_id' => $owner, 'is_active' => $active]);
        foreach (array_filter(['fa' => $fa, 'en' => $en]) as $locale => $name) {
            $entry->translations()->create([
                'locale' => $locale, 'status' => 'published', 'name' => $name,
                'slug' => "demo-taxonomy-$suffix-$locale",
            ]);
        }
        if ($type === 'collection') {
            // Demo data is shown as already approved, and keeps a draft member to show it stays hidden.
            $entry->forceFill(['published_at' => now()])->save();
            $entry->products()->sync(array_combine($products, array_map(fn ($place) => ['position' => $place], array_keys($products))));
        } else {
            TaxonomyMembership::sync($entry, $products);
        }
    }
}
