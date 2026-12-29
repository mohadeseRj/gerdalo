<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The list of order states grows with the flow, so it is no longer fixed in the column type.
        Schema::table('orders', function (Blueprint $table) {
            $table->string('status', 24)->default('pending_payment')->change();
        });
        Schema::table('orders', function (Blueprint $table) {
            // What the buyer confirmed; the same confirmation never makes a second order.
            $table->string('quote', 64)->nullable();
            $table->json('amounts')->nullable();
            // Address, recipient, delivery and code as they were when the order was placed.
            $table->longText('snapshot')->nullable();
            $table->string('locale', 2)->default('fa');
            $table->dateTime('reserved_until')->nullable();
            $table->timestamp('paid_at')->nullable();
            // Why the order waits for finance or a refund.
            $table->string('problem', 16)->nullable();
            $table->index(['status', 'reserved_until']);
        });
        Schema::create('order_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->uuid('cart_line_id');
            $table->foreignId('variant_id')->constrained('catalog_variants')->restrictOnDelete();
            // The variant that carries the stock.
            $table->foreignId('source_variant_id')->constrained('catalog_variants')->restrictOnDelete();
            $table->unsignedBigInteger('product_id')->nullable();
            $table->uuid('project_id')->nullable();
            $table->unsignedInteger('print_revision')->nullable();
            $table->json('design')->nullable();
            $table->json('label');
            $table->unsignedInteger('quantity');
            $table->unsignedBigInteger('unit_toman');
            $table->unsignedBigInteger('original_toman');
            $table->unsignedBigInteger('total_toman');
            // Base, tier, factor, shares and price revision used for this line.
            $table->json('pricing');
        });
        Schema::create('payment_gateways', function (Blueprint $table) {
            $table->string('key', 20)->primary();
            $table->boolean('is_active')->default(false);
            $table->unsignedSmallInteger('position')->default(0);
            // Errors in a row; a success sets it back to zero.
            $table->unsignedInteger('failures')->default(0);
            $table->string('last_error', 500)->nullable();
            $table->timestamp('last_error_at')->nullable();
        });
        Schema::create('payment_attempts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->restrictOnDelete();
            // Set only while the result is open: one order never has two open payments.
            $table->unsignedBigInteger('open_order_id')->nullable()->unique();
            $table->string('gateway', 20);
            $table->string('token', 40)->unique();
            $table->string('gateway_ref', 100)->nullable();
            $table->string('url', 1000)->nullable();
            $table->unsignedBigInteger('amount_toman');
            $table->json('amounts');
            $table->string('status', 10)->default('open');
            $table->unsignedBigInteger('reported_amount')->nullable();
            $table->string('reported_unit', 3)->nullable();
            $table->string('tracking_code', 100)->nullable();
            $table->string('error', 500)->nullable();
            // Money taken for an order that was already paid; it has to be returned.
            $table->boolean('duplicate')->default(false);
            $table->timestamp('result_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'updated_at']);
        });
        // Set by the sales stop of the panel; new orders are refused while it has a message.
        Schema::table('marketplace_settings', function (Blueprint $table) {
            $table->string('sales_stop_message', 500)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('marketplace_settings', fn (Blueprint $table) => $table->dropColumn('sales_stop_message'));
        Schema::dropIfExists('payment_attempts');
        Schema::dropIfExists('payment_gateways');
        Schema::dropIfExists('order_lines');
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['status', 'reserved_until']);
            $table->dropColumn(['quote', 'amounts', 'snapshot', 'locale', 'reserved_until', 'paid_at', 'problem']);
        });
    }
};
