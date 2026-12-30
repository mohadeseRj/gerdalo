<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contacts', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->index();
            $table->string('topic', 24)->default('other');
            $table->string('reply_channel', 12)->nullable();
        });
        Schema::table('users', fn (Blueprint $table) => $table->unsignedSmallInteger('design_factor_limit')->default(300));
    }
};