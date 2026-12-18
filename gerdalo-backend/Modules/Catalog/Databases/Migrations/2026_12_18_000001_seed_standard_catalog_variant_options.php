<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Services\CatalogColorPalette;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('catalog_variant_options', function (Blueprint $table) {
            $table->string('kind', 8);
            $table->string('key', 24);
            $table->string('label_fa', 80);
            $table->string('label_en', 80);
            $table->string('swatch', 7)->nullable();
            $table->unsignedSmallInteger('position');
            $table->primary(['kind', 'key']);
        });

        $rows = [];
        foreach (CatalogColorPalette::choices() as $position => $color) {
            $rows[] = [
                'kind' => 'color', 'key' => $color['key'], 'label_fa' => $color['labels']['fa'],
                'label_en' => $color['labels']['en'], 'swatch' => $color['swatch'], 'position' => $position,
            ];
        }
        foreach (['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] as $position => $size) {
            $rows[] = [
                'kind' => 'size', 'key' => strtolower($size), 'label_fa' => $size,
                'label_en' => $size, 'swatch' => null, 'position' => $position,
            ];
        }
        DB::table('catalog_variant_options')->insert($rows);
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_variant_options');
    }
};
