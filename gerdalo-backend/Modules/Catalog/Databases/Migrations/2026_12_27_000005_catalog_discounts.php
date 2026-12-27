<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('catalog_discount_rules', function (Blueprint $table) {
            $table->id();
            $table->uuid('batch')->index();
            $table->string('scope', 12);
            $table->string('target', 80);
            $table->unsignedTinyInteger('percent');
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->index(['scope', 'target', 'starts_at', 'ends_at']);
            $table->index(['ends_at', 'starts_at']);
        });
        Schema::create('catalog_discount_lock', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
        });
        DB::table('catalog_discount_lock')->insert(['id' => 1]);
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_discount_rules');
        Schema::dropIfExists('catalog_discount_lock');
    }
};
