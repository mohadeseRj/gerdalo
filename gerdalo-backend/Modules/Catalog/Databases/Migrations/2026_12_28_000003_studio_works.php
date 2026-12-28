<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('studio_works', function (Blueprint $table) {
            $table->id();
            $table->foreignId('designer_id')->constrained('users');
            $table->string('name')->default('');
            $table->string('status', 24)->default('draft');
            $table->unsignedInteger('revision')->default(0);
            $table->json('draft');
            $table->json('approved')->nullable();
            $table->json('issues')->nullable();
            $table->json('partners')->nullable();
            $table->unsignedSmallInteger('factor_limit')->default(300);
            $table->string('factor_basis')->nullable();
            $table->foreignId('reviewer_id')->nullable()->constrained('users');
            $table->timestamp('opened_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->text('stop_reason')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'submitted_at']);
            $table->index(['designer_id', 'status']);
        });
        Schema::create('studio_work_products', function (Blueprint $table) {
            $table->foreignId('studio_work_id')->constrained();
            $table->foreignId('product_model_id')->constrained();
            $table->foreignId('product_id')->unique()->constrained();
            $table->boolean('customizable')->default(false);
            $table->boolean('stopped')->default(false);
            $table->json('snapshot');
            $table->primary(['studio_work_id', 'product_model_id']);
        });
        Schema::create('studio_topics', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 10);
            $table->string('fa');
            $table->string('en');
            $table->unsignedBigInteger('merged_into')->nullable();
            $table->unique(['kind', 'fa']);
        });
        DB::table('studio_topics')->insert([
            ['kind' => 'style', 'fa' => 'مینیمال', 'en' => 'Minimal'],
            ['kind' => 'style', 'fa' => 'تصویرسازی', 'en' => 'Illustration'],
            ['kind' => 'topic', 'fa' => 'طبیعت', 'en' => 'Nature'],
            ['kind' => 'topic', 'fa' => 'انتزاعی', 'en' => 'Abstract'],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('studio_work_products');
        Schema::dropIfExists('studio_works');
        Schema::dropIfExists('studio_topics');
    }
};
