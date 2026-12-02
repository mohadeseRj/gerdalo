<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->unsignedInteger('designer_profile_version')->default(1));
        $this->dropOwnerCheck();
        Schema::table('content_translations', function (Blueprint $table) {
            $table->foreignId('designer_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->unique(['designer_id', 'locale']);
        });
        $this->addOwnerCheck(true);

        DesignerAccess::installPermissions(DesignerAccess::profilePermissions());
    }

    public function down(): void
    {
        $this->dropOwnerCheck();
        DB::table('content_translations')->where('entity_type', 'designer')->delete();
        Schema::table('content_translations', function (Blueprint $table) {
            $table->dropUnique(['designer_id', 'locale']);
            $table->dropConstrainedForeignId('designer_id');
        });
        $this->addOwnerCheck(false);
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('designer_profile_version'));
    }

    private function dropOwnerCheck(): void
    {
        $connection = DB::connection();
        if ($connection->getDriverName() === 'sqlite') {
            foreach (['INSERT', 'UPDATE'] as $event) {
                DB::unprepared("DROP TRIGGER translation_owner_$event");
            }
        } else {
            $drop = $connection->isMaria() ? 'DROP CONSTRAINT' : 'DROP CHECK';
            DB::statement("ALTER TABLE content_translations $drop translation_owner");
        }
    }

    private function addOwnerCheck(bool $includesDesigner): void
    {
        $types = ['product', 'category', 'variant', 'image'];
        if ($includesDesigner) {
            $types[] = 'designer';
        }
        $condition = implode(' OR ', array_map(function (string $owner) use ($types) {
            $columns = array_map(fn (string $type) => $type.'_id IS '.($type === $owner ? 'NOT NULL' : 'NULL'), $types);

            return "(entity_type = '$owner' AND ".implode(' AND ', $columns).')';
        }, $types));
        if (DB::getDriverName() === 'sqlite') {
            $check = preg_replace('/\b(entity_type|product_id|category_id|variant_id|image_id|designer_id)\b/', 'NEW.$1', $condition);
            foreach (['INSERT', 'UPDATE'] as $event) {
                DB::unprepared("CREATE TRIGGER translation_owner_$event BEFORE $event ON content_translations WHEN NOT ($check) BEGIN SELECT RAISE(ABORT, 'Invalid translation owner'); END");
            }
        } else {
            DB::statement("ALTER TABLE content_translations ADD CONSTRAINT translation_owner CHECK ($condition)");
        }
    }
};
