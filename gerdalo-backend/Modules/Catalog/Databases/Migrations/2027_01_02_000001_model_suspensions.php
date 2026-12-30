<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('model_suspensions', function (Blueprint $table) {
            $table->unsignedBigInteger('model_id');
            $table->unsignedBigInteger('product_id');
            $table->unsignedInteger('version');
            $table->boolean('visible');
            $table->dateTime('published_at')->nullable();
            $table->boolean('customizable')->default(false);
            $table->primary(['model_id', 'product_id']);
        });
    }
};