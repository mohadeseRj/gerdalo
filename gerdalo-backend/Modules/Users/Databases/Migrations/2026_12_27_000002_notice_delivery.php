<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notice_templates', function (Blueprint $table) {
            $table->string('event')->primary();
            $table->json('body');
        });
        Schema::create('notice_deliveries', function (Blueprint $table) {
            $table->uuid('notice_id')->primary();
            $table->foreign('notice_id')->references('id')->on('notifications')->cascadeOnDelete();
            $table->string('section');
            $table->string('channel');
            $table->string('status')->index();
            $table->unsignedInteger('attempts')->default(0);
            $table->string('error')->nullable();
            $table->timestamps();
        });
        Schema::table('notifications', function (Blueprint $table) {
            $table->string('notice_group')->nullable();
            $table->string('notice_section')->nullable();
            $table->date('sales_day')->nullable();
            $table->unique(['notifiable_id', 'sales_day']);
            $table->index(['type', 'created_at']);
        });
    }
};
