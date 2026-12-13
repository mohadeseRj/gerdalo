<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const TABLES = ['collection' => 'catalog_collections', 'tag' => 'catalog_tags'];

    public function up(): void
    {
        foreach (self::TABLES as $type => $table) {
            Schema::create($table, function (Blueprint $schema) use ($type) {
                $schema->id();
                $designer = $schema->foreignId('designer_id');
                if ($type === 'collection') {
                    $designer->nullable();
                    $schema->string('image_path')->nullable();
                    $schema->unsignedInteger('position')->default(0);
                }
                $designer->constrained('users')->restrictOnDelete();
                $schema->unsignedBigInteger('scope_id')->default(0);
                $schema->unique(['id', 'scope_id']);
                $schema->index('designer_id');
                $schema->boolean('is_active')->default(true);
                $schema->boolean('is_blocked')->default(false);
                $schema->unsignedInteger('version')->default(1);
                $schema->timestamps();
                $schema->softDeletes();
            });
            $this->check($table, 'taxonomy_scope', 'scope_id = COALESCE(designer_id, 0)', ['scope_id', 'designer_id']);

            Schema::create("catalog_{$type}_product", function (Blueprint $schema) use ($type, $table) {
                $schema->foreignId("{$type}_id")->constrained($table)->cascadeOnDelete();
                $schema->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                if ($type === 'collection') {
                    $schema->unsignedInteger('position');
                }
                $schema->primary(["{$type}_id", 'product_id']);
                $schema->index('product_id');
            });
        }

        $this->dropCheck('content_translations', 'translation_owner');
        Schema::table('content_translations', function (Blueprint $table) {
            $table->dropUnique(['entity_type', 'locale', 'slug']);
            $table->unsignedBigInteger('slug_scope')->default(0);
            foreach (self::TABLES as $type => $ownerTable) {
                $table->foreignId("{$type}_id")->nullable();
                $table->foreign(["{$type}_id", 'slug_scope'], "{$type}_translation_owner")
                    ->references(['id', 'scope_id'])->on($ownerTable)->restrictOnDelete();
                $table->unique(["{$type}_id", 'locale']);
            }
            $table->string('slug_locale', 10)
                ->virtualAs("CASE WHEN entity_type = 'collection' AND slug_scope = 0 THEN '' ELSE locale END");
            $table->unique(['entity_type', 'slug_scope', 'slug_locale', 'slug'], 'translation_scoped_slug');
        });
        $this->translationOwnerCheck(true);
    }

    public function down(): void
    {
        $this->dropCheck('content_translations', 'translation_owner');
        DB::table('content_translations')->whereIn('entity_type', array_keys(self::TABLES))->delete();
        $sqlite = DB::getDriverName() === 'sqlite';
        Schema::table('content_translations', function (Blueprint $table) use ($sqlite) {
            $table->dropUnique('translation_scoped_slug');
            foreach (self::TABLES as $type => $ownerTable) {
                $table->dropForeign($sqlite ? ["{$type}_id", 'slug_scope'] : "{$type}_translation_owner");
                $table->dropUnique(["{$type}_id", 'locale']);
            }
        });
        Schema::table('content_translations', fn (Blueprint $table) => $table->dropColumn('slug_locale'));
        Schema::table('content_translations', function (Blueprint $table) {
            $table->dropColumn(['collection_id', 'tag_id', 'slug_scope']);
            $table->unique(['entity_type', 'locale', 'slug']);
        });
        $this->translationOwnerCheck(false);
        foreach (self::TABLES as $type => $table) {
            Schema::drop("catalog_{$type}_product");
            Schema::drop($table);
        }
    }

    private function translationOwnerCheck(bool $includesTaxonomies): void
    {
        $types = ['product', 'category', 'variant', 'image', 'designer'];
        if ($includesTaxonomies) {
            $types = [...$types, ...array_keys(self::TABLES)];
        }
        $columns = array_map(fn (string $type) => "{$type}_id", $types);
        $conditions = array_map(function (string $owner) use ($types, $includesTaxonomies) {
            $constraints = array_map(fn (string $type) => "{$type}_id IS ".($type === $owner ? 'NOT NULL' : 'NULL'), $types);
            if ($includesTaxonomies && !isset(self::TABLES[$owner])) {
                $constraints[] = 'slug_scope = 0';
            }

            return "(entity_type = '$owner' AND ".implode(' AND ', $constraints).')';
        }, $types);
        $this->check('content_translations', 'translation_owner', implode(' OR ', $conditions), [...$columns, 'entity_type', 'slug_scope']);
    }

    private function check(string $table, string $name, string $condition, array $columns): void
    {
        if (DB::getDriverName() === 'sqlite') {
            $condition = preg_replace('/\b('.implode('|', $columns).')\b/', 'NEW.$1', $condition);
            foreach (['INSERT', 'UPDATE'] as $event) {
                $trigger = $name === 'translation_owner' ? "{$name}_$event" : "{$table}_{$name}_$event";
                DB::unprepared("CREATE TRIGGER $trigger BEFORE $event ON $table WHEN NOT ($condition) BEGIN SELECT RAISE(ABORT, 'Invalid owner scope'); END");
            }
        } else {
            $constraint = $name === 'translation_owner' ? $name : "{$table}_$name";
            DB::statement("ALTER TABLE $table ADD CONSTRAINT $constraint CHECK ($condition)");
        }
    }

    private function dropCheck(string $table, string $name): void
    {
        if (DB::getDriverName() === 'sqlite') {
            foreach (['INSERT', 'UPDATE'] as $event) {
                DB::unprepared("DROP TRIGGER {$name}_$event");
            }
        } else {
            $drop = DB::connection()->isMaria() ? 'DROP CONSTRAINT' : 'DROP CHECK';
            DB::statement("ALTER TABLE $table $drop $name");
        }
    }
};
