<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        if (DB::getDriverName() !== 'mysql') return;
        DB::statement("ALTER TABLE users MODIFY user_type ENUM('Basic User','Info User','Website Editor','Admin') NOT NULL DEFAULT 'Basic User'");
        DB::table('users')->where('user_type', 'Website Editor')->update(['user_type' => 'Admin']);
        DB::statement("ALTER TABLE users MODIFY user_type ENUM('Basic User','Info User','Admin') NOT NULL DEFAULT 'Basic User'");
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'mysql') return;
        DB::statement("ALTER TABLE users MODIFY user_type ENUM('Basic User','Info User','Website Editor','Admin') NOT NULL DEFAULT 'Basic User'");
        DB::table('users')->where('user_type', 'Admin')->update(['user_type' => 'Website Editor']);
        DB::statement("ALTER TABLE users MODIFY user_type ENUM('Basic User','Info User','Website Editor') NOT NULL DEFAULT 'Basic User'");
    }
};
