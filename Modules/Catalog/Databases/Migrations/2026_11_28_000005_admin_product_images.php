<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up():void{Schema::table('product_images',function(Blueprint$t){$t->boolean('is_primary')->default(false)->index();$t->string('stored_path')->nullable();$t->string('thumbnail_path')->nullable();$t->string('original_name')->nullable();$t->string('mime_type',32)->nullable();$t->unsignedBigInteger('size_bytes')->nullable();$t->unsignedInteger('width')->nullable();$t->unsignedInteger('height')->nullable();$t->timestamps();});}
    public function down():void{Schema::table('product_images',function(Blueprint$t){$t->dropIndex(['is_primary']);$t->dropColumn(['is_primary','stored_path','thumbnail_path','original_name','mime_type','size_bytes','width','height','created_at','updated_at']);});}
};
