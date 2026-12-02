<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('designer_status', 24)->nullable()->index();
            $table->text('designer_rejection_reason')->nullable();
        });
        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('designer_id')->nullable()->constrained('users')->restrictOnDelete();
        });
        Schema::create('designer_terms_versions', function (Blueprint $table) {
            $table->unsignedInteger('version')->primary();
            $table->text('body');
            $table->timestamp('effective_at')->index();
        });
        Schema::create('designer_terms_acceptances', function (Blueprint $table) {
            $table->foreignId('designer_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->foreign('version')->references('version')->on('designer_terms_versions')->restrictOnDelete();
            $table->timestamp('accepted_at');
            $table->primary(['designer_id', 'version']);
        });

        DB::table('designer_terms_versions')->insert([
            'version' => 1,
            'body' => "قوانین طراحان — موقت\nاین متن نمونهٔ موقت است و بعداً جایگزین می‌شود. طراح متعهد است فقط طرح‌هایی را ارسال کند که حق استفاده و انتشار آن‌ها را دارد.",
            'effective_at' => now(),
        ]);
        DesignerAccess::installPermissions(DesignerAccess::permissions());
        DesignerAccess::installRole();
        DB::table('users')->where('type', User::TYPE_DESIGNER)
            ->update(['designer_status' => DesignerAccess::PENDING, 'is_active' => false]);
        User::query()->designers()->eachById(fn (User $user) => $user->assignRole(User::TYPE_DESIGNER));
    }

    public function down(): void
    {
        Schema::dropIfExists('designer_terms_acceptances');
        Schema::dropIfExists('designer_terms_versions');
        Schema::table('products', fn (Blueprint $table) => $table->dropConstrainedForeignId('designer_id'));
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['designer_status']);
            $table->dropColumn(['designer_status', 'designer_rejection_reason']);
        });
    }
};
