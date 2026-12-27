<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalog_categories', function (Blueprint $table) {
            $table->unsignedBigInteger('parent_id')->nullable()->index();
            $table->json('model_defaults')->nullable();
        });
        Schema::table('catalog_variants', fn (Blueprint $table) => $table->unsignedInteger('reserved_stock')->default(0));
        if (DB::getDriverName() === 'sqlite') {
            foreach (['insert', 'update'] as $event) {
                DB::statement("CREATE TRIGGER variants_reserved_$event BEFORE $event ON catalog_variants
                    WHEN NEW.reserved_stock < 0 OR NEW.stock < NEW.reserved_stock
                    BEGIN SELECT RAISE(ABORT, 'invalid reserved stock'); END");
            }
        } else {
            DB::statement('ALTER TABLE catalog_variants ADD CONSTRAINT variants_reserved_stock CHECK (reserved_stock >= 0 AND stock >= reserved_stock)');
        }
        Schema::create('catalog_raw_drafts', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('model_id');
            $table->json('snapshot');
            $table->timestamp('updated_at');
            $table->primary(['user_id', 'model_id']);
        });
        Schema::create('catalog_restock_requests', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('variant_id')->constrained('catalog_variants')->restrictOnDelete();
            $table->timestamp('created_at');
            $table->primary(['user_id', 'variant_id']);
        });
    }
};
