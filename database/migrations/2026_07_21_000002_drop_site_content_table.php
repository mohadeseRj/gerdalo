<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('site_content');
    }

    public function down(): void
    {
        Schema::create('site_content', function ($table) {
            $table->id();
            $table->json('content');
            $table->timestamps();
        });
    }
};
