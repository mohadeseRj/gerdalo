<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Models\Order;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('printers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 160);
            $table->string('phone', 20);
            $table->string('address', 500);
            // Raw product models this print shop can print.
            $table->json('models');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedBigInteger('printer_id')->nullable()->index();
            // Set by the rush option of a design pack; no order has it before packs are sold.
            $table->boolean('urgent')->default(false);
            // The last day of the promised delivery; an order not sent by then is late.
            $table->date('due_date')->nullable();
            $table->string('tracking_code', 100)->nullable();
            $table->string('revision_reason', 500)->nullable();
            $table->timestamp('shipped_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('delivery_asked_at')->nullable();
            $table->string('delivery_answer', 3)->nullable();
            // "open" while the team has to find out whether the parcel arrived.
            $table->string('follow_up', 6)->nullable();
            $table->timestamp('brief_built_at')->nullable();
            $table->string('brief_error', 500)->nullable();
        });
        Schema::table('order_lines', function (Blueprint $table) {
            // Gallery art of a ready product as it was when ordered.
            $table->json('print_source')->nullable();
            // The order's own copy of the print files; later edits of a design never reach it.
            $table->json('print_files')->nullable();
        });
        Schema::create('order_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->string('actor_name', 160)->nullable();
            $table->string('type', 24);
            $table->string('from_status', 24)->nullable();
            $table->string('to_status', 24)->nullable();
            $table->string('body', 1000)->nullable();
            $table->timestamp('created_at');
        });
        // Orders placed before this step get their delivery day from what they stored.
        Order::whereNotNull('snapshot')->chunkById(100, function ($orders) {
            foreach ($orders as $order) {
                $delivery = $order->snapshot['delivery'] ?? [];
                $order->timestamps = false;
                $order->forceFill(['due_date' => $delivery['date'] ?? $delivery['to'] ?? null])->save();
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_events');
        Schema::table('order_lines', fn (Blueprint $table) => $table->dropColumn(['print_source', 'print_files']));
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['printer_id']);
            $table->dropColumn(['printer_id', 'urgent', 'due_date', 'tracking_code', 'revision_reason', 'shipped_at',
                'delivered_at', 'delivery_asked_at', 'delivery_answer', 'follow_up', 'brief_built_at', 'brief_error']);
        });
        Schema::dropIfExists('printers');
    }
};
