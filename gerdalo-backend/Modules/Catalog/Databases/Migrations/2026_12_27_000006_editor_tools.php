<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('catalog_editor_tools', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 12);
            $table->json('content');
            $table->string('path')->nullable();
            $table->boolean('published')->default(false);
            $table->unsignedBigInteger('actor_id');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_editor_tools');
    }
};
