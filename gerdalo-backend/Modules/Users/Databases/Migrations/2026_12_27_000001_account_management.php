<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('display_name', 100)->nullable();
            $table->char('national_id_key', 64)->nullable()->unique();
            $table->unsignedInteger('session_version')->default(0);
        });
        Schema::table('marketplace_addresses', function (Blueprint $table) {
            $table->boolean('is_default')->default(false);
            $table->timestamp('last_used_at')->nullable();
            $table->softDeletes();
        });
        foreach (\Modules\Users\Models\User::withTrashed()->whereNotNull('national_id')->cursor() as $user) {
            $user->forceFill(['national_id_key' => \Modules\Users\Support\MarketplaceIdentity::fingerprint($user->national_id)])->saveQuietly();
        }
        foreach (\Illuminate\Support\Facades\DB::table('marketplace_addresses')->selectRaw('MAX(id) as id')->groupBy('user_id')->get() as $row) {
            \Illuminate\Support\Facades\DB::table('marketplace_addresses')->where('id', $row->id)->update(['is_default' => true]);
        }
    }
};
