<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
return new class extends Migration {
    public function up(): void {
        Schema::create('languages', function (Blueprint $t) {
            $t->string('code', 10)->primary(); $t->string('name'); $t->enum('direction',['rtl','ltr']);
            $t->boolean('is_active')->default(true); $t->unsignedInteger('position')->default(0);
        });
        DB::table('languages')->insert([
            ['code'=>'fa','name'=>'فارسی','direction'=>'rtl','is_active'=>true,'position'=>0],
            ['code'=>'en','name'=>'English','direction'=>'ltr','is_active'=>true,'position'=>1],
        ]);
        Schema::create('language_settings', function (Blueprint $t) {
            $t->unsignedTinyInteger('id')->primary();
            $t->string('default_code',10);
            $t->foreign('default_code')->references('code')->on('languages')->restrictOnDelete();
        });
        DB::table('language_settings')->insert(['id'=>1,'default_code'=>'fa']);
        Schema::create('content_translations', function (Blueprint $t) {
            $t->id(); $t->string('entity_type',20); $t->string('locale',10);
            $t->foreign('locale')->references('code')->on('languages')->restrictOnDelete();
            foreach (['product'=>'products','category'=>'catalog_categories','variant'=>'catalog_variants','image'=>'product_images'] as $type=>$table) {
                $t->foreignId($type.'_id')->nullable()->constrained($table)->cascadeOnDelete();
                $t->unique([$type.'_id','locale']);
            }
            foreach (['name','title','slug','color','size','model','alt'] as $field) $t->string($field)->nullable();
            $t->text('description')->nullable();
            $t->unique(['entity_type','locale','slug']);
        });
        $condition = "(entity_type = 'product' AND product_id IS NOT NULL AND category_id IS NULL AND variant_id IS NULL AND image_id IS NULL) OR (entity_type = 'category' AND category_id IS NOT NULL AND product_id IS NULL AND variant_id IS NULL AND image_id IS NULL) OR (entity_type = 'variant' AND variant_id IS NOT NULL AND product_id IS NULL AND category_id IS NULL AND image_id IS NULL) OR (entity_type = 'image' AND image_id IS NOT NULL AND product_id IS NULL AND category_id IS NULL AND variant_id IS NULL)";
        if (DB::getDriverName() === 'sqlite') {
            foreach (['INSERT','UPDATE'] as $event) {
                $check = preg_replace('/\b(entity_type|product_id|category_id|variant_id|image_id)\b/', 'NEW.$1', $condition);
                DB::unprepared("CREATE TRIGGER translation_owner_$event BEFORE $event ON content_translations WHEN NOT ($check) BEGIN SELECT RAISE(ABORT, 'Invalid translation owner'); END");
            }
            DB::unprepared("CREATE TRIGGER protect_default_update BEFORE UPDATE ON languages WHEN OLD.code = (SELECT default_code FROM language_settings WHERE id = 1) AND NEW.is_active != 1 BEGIN SELECT RAISE(ABORT, 'Default language is protected'); END");
            DB::unprepared("CREATE TRIGGER protect_default_delete BEFORE DELETE ON languages WHEN OLD.code = (SELECT default_code FROM language_settings WHERE id = 1) BEGIN SELECT RAISE(ABORT, 'Default language is protected'); END");
        } else {
            DB::statement("ALTER TABLE content_translations ADD CONSTRAINT translation_owner CHECK ($condition)");
            DB::unprepared("CREATE TRIGGER protect_default_update BEFORE UPDATE ON languages FOR EACH ROW BEGIN IF OLD.code = (SELECT default_code FROM language_settings WHERE id = 1) AND NEW.is_active != 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Default language is protected'; END IF; END");
            DB::unprepared("CREATE TRIGGER protect_default_delete BEFORE DELETE ON languages FOR EACH ROW BEGIN IF OLD.code = (SELECT default_code FROM language_settings WHERE id = 1) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Default language is protected'; END IF; END");
        }
        // Streaming backfill preserves every original field and leaves legacy columns intact.
        foreach (['product'=>['products',['name','title','slug','description']], 'category'=>['catalog_categories',['name','slug']], 'variant'=>['catalog_variants',['color','size','model']], 'image'=>['product_images',['alt']]] as $type=>[$table,$fields]) {
            DB::table($table)->orderBy('id')->chunkById(250, function ($rows) use ($type,$fields) {
                $records=[];
                foreach ($rows as $row) {
                    $record=['entity_type'=>$type,$type.'_id'=>$row->id,'locale'=>'fa'];
                    foreach ($fields as $field) $record[$field]=$row->$field;
                    $records[]=$record;
                }
                DB::table('content_translations')->insert($records);
            });
        }
    }
    public function down(): void { Schema::dropIfExists('content_translations'); Schema::dropIfExists('language_settings'); Schema::dropIfExists('languages'); }
};
