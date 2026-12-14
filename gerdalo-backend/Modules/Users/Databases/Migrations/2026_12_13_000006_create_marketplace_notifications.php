<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Auth\Models\Permission;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->morphs('notifiable');
            $table->string('type');
            $table->text('data');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['notifiable_type', 'notifiable_id', 'read_at'], 'notifications_read_index');
        });

        Schema::create('marketplace_notice_dispatches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->char('payload_hash', 64);
            $table->unsignedInteger('sent_count')->default(0);
            $table->timestamps();
        });

        DesignerAccess::installPermissions([PermissionCatalog::SEND_NOTIFICATIONS => 'Send marketplace notifications'], 'Notifications');
    }

    public function down(): void
    {
        Permission::query()->where('name', PermissionCatalog::SEND_NOTIFICATIONS)
            ->where('guard_name', PermissionCatalog::GUARD)->first()?->delete();
        Schema::dropIfExists('marketplace_notice_dispatches');
        Schema::dropIfExists('notifications');
    }
};
