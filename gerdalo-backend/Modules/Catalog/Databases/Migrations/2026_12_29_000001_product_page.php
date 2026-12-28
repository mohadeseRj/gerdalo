<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Website\Pages\Services\SiteContent;

return new class extends Migration
{
    public function up(): void
    {
        // Ready products stay in product_favorites; raw models and designs are kept here.
        Schema::create('catalog_favorites', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 8);
            $table->unsignedBigInteger('item_id');
            $table->timestamp('created_at');
            $table->primary(['user_id', 'type', 'item_id']);
        });
        Schema::create('product_companions', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('related_product_id')->constrained('products')->cascadeOnDelete();
            $table->unsignedSmallInteger('position')->default(0);
            $table->primary(['product_id', 'related_product_id']);
        });
        // Empty for raw models, set when the request was made on a ready product.
        Schema::table('catalog_restock_requests', fn (Blueprint $table) => $table->unsignedBigInteger('product_id')->nullable()->index());

        $content = json_encode(SiteContent::defaults('product'), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        DB::table('site_contents')->insertOrIgnore(['key' => 'product', 'draft' => $content, 'published' => $content, 'version' => 1, 'published_at' => now()]);
    }

    public function down(): void
    {
        DB::table('site_contents')->where('key', 'product')->delete();
        Schema::table('catalog_restock_requests', fn (Blueprint $table) => $table->dropColumn('product_id'));
        Schema::dropIfExists('product_companions');
        Schema::dropIfExists('catalog_favorites');
    }
};
