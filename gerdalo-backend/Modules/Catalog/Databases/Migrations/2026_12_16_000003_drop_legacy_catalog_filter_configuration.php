<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Services\CatalogFilterBackfill;

return new class extends Migration
{
    public function up(): void
    {
        $revision = DB::table('catalog_filter_revisions')->find(1);
        if (! Schema::hasTable('catalog_filter_configuration')) {
            if (($revision->activated_at ?? null) === null) {
                throw new RuntimeException('The legacy filter table is absent and relational filters are not active.');
            }

            return;
        }

        $legacy = DB::table('catalog_filter_configuration')->find(1);
        $pristine = $revision !== null && (int) $revision->version === 0 && $revision->activated_at === null
            && $revision->legacy_checksum === null && $legacy !== null && (int) $legacy->version === 1
            && ! DB::table('catalog_categories')->exists() && ! DB::table('products')->exists()
            && json_decode($legacy->filters, true, flags: JSON_THROW_ON_ERROR) == [
                ['key' => 'type', 'source' => 'type', 'labels' => ['fa' => 'نوع محصول', 'en' => 'Product type'], 'sections' => ['products'], 'options' => []],
                ['key' => 'category_id', 'source' => 'category_id', 'labels' => ['fa' => 'دسته‌بندی', 'en' => 'Category'], 'sections' => ['products'], 'options' => []],
            ];
        if ($pristine) {
            $report = app(CatalogFilterBackfill::class)->run(true, true);
            if ($report['status'] !== 'activated' || $report['parity'] !== true) {
                throw new RuntimeException('Could not verify the relational copy of the default catalog filters.');
            }
            $revision = DB::table('catalog_filter_revisions')->find(1);
            $legacy = DB::table('catalog_filter_configuration')->find(1);
        } else {
            $backup = getenv('CATALOG_FILTER_BACKUP_PATH');
            if ($backup === false || ! is_file($backup) || ! is_readable($backup) || ! filesize($backup)) {
                throw new RuntimeException('Set CATALOG_FILTER_BACKUP_PATH to a backup of this database before dropping the legacy table.');
            }
        }

        if ($legacy === null || ($revision->activated_at ?? null) === null
            || $revision->legacy_checksum !== hash('sha256', $legacy->filters)) {
            throw new RuntimeException('Verify the filter cutover before dropping the legacy table. Its contents do not match an active transfer.');
        }

        Schema::drop('catalog_filter_configuration');
    }

    public function down(): void
    {
        throw new RuntimeException('Recover the legacy catalog filter configuration from the pre-drop database backup.');
    }
};
