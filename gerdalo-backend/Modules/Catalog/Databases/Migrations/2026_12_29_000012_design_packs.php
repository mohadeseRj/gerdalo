<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('design_packs', function (Blueprint $table) {
            $table->id();
            $table->string('name_fa', 100);
            $table->string('name_en', 100);
            $table->string('description_fa', 1000)->nullable();
            $table->string('description_en', 1000)->nullable();
            // Final amount, printing included; tax and gateway are not added again (D-04).
            $table->unsignedBigInteger('price_toman');
            // A pack fits a product whose category (or a parent of it) or whose model is listed.
            $table->json('categories');
            $table->json('models');
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->unsignedBigInteger('version')->default(1);
            $table->timestamps();
        });
        // The one "I am in a hurry" tariff of all packs; empty means it is not offered.
        Schema::create('design_pack_settings', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedBigInteger('rush_toman')->nullable();
            $table->unsignedBigInteger('version')->default(1);
        });
        DB::table('design_pack_settings')->insert(['id' => 1]);
        Schema::table('cart_lines', function (Blueprint $table) {
            $table->unsignedBigInteger('pack_id')->nullable();
            $table->boolean('pack_urgent')->default(false);
            // Pack and urgency amount the buyer last saw, so a new tariff is announced.
            $table->unsignedBigInteger('seen_pack')->default(0);
        });
        Schema::table('order_lines', fn (Blueprint $table) => $table->unsignedBigInteger('pack_id')->nullable());
        Schema::table('orders', function (Blueprint $table) {
            // Design step of a paid order with a pack, next to its main status (D-11).
            $table->string('design_stage', 24)->nullable()->index();
            // Phone and messenger of the coordination, encrypted.
            $table->text('design_contact')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['design_stage']);
            $table->dropColumn(['design_stage', 'design_contact']);
        });
        Schema::table('order_lines', fn (Blueprint $table) => $table->dropColumn('pack_id'));
        Schema::table('cart_lines', fn (Blueprint $table) => $table->dropColumn(['pack_id', 'pack_urgent', 'seen_pack']));
        Schema::dropIfExists('design_pack_settings');
        Schema::dropIfExists('design_packs');
    }
};
