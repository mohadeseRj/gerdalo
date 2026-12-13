<?php

namespace Tests;

use Illuminate\Support\Facades\DB;

trait PublishesCatalogFixtures
{
    private function publishFixture(string $type, string $table, int $id, array $fields): void
    {
        $columns = (array) DB::table($table)->find($id, $fields);
        DB::table('content_translations')->insertOrIgnore($columns + [
            'entity_type' => $type, $type.'_id' => $id,
            'locale' => 'fa', 'status' => 'published',
        ]);
    }

    private function publishProductFixture(int $id): void
    {
        $this->publishFixture('product', 'products', $id, ['name', 'title', 'slug', 'description']);
    }
}
