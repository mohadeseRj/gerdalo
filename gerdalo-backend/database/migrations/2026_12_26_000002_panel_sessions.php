<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Auth\Support\PanelPermissions;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('panel_sessions', function (Blueprint $table) {
            $table->char('token_hash', 64)->primary();
            $table->foreignId('user_id')->constrained();
            $table->timestamp('started_at');
            $table->timestamp('last_activity_at');
        });
        PanelPermissions::install();
    }
};
