<?php

namespace Modules\Users\Notifications;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class NoticeCatalog
{
    // Audience, panel section, additional channel, destination, titles and bodies.
    private const EVENTS = [
        'order_created' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'ثبت سفارش', 'Order placed', '{name}، سفارش {order} به مبلغ {amount} تومان ثبت شد.', '{name}, order {order} was placed for {amount} toman.'],
        'payment_result' => ['account', 'payments', 'bale', '/account/orders/{order}/',
            'نتیجهٔ پرداخت', 'Payment result', 'پرداخت سفارش {order} به مبلغ {amount} تومان، {status}.', 'Payment for order {order} ({amount} toman) is {status}.'],
        'order_status' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'وضعیت سفارش', 'Order status', 'وضعیت سفارش {order} به «{status}» تغییر کرد.', 'Order {order} is now {status}.'],
        'revision_required' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'اصلاح طرح', 'Design revision', 'طرح سفارش {order} نیاز به اصلاح دارد. دلیل: {reason}', 'The design for order {order} needs a revision. Reason: {reason}'],
        'revision_reminder' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'یادآوری اصلاح طرح', 'Design revision reminder', 'طرح سفارش {order} هنوز منتظر اصلاح است. {days} روز تا پایان مهلت مانده.',
            'The design for order {order} is still waiting. Days left: {days}.'],
        'delivery_check' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'بسته به دستت رسید؟', 'Did your parcel arrive?', 'بستهٔ سفارش {order} به دستت رسید؟', 'Did the parcel of order {order} arrive?'],
        'order_cancelled' => ['account', 'orders', 'bale', '/account/orders/{order}/',
            'لغو سفارش', 'Order cancelled', 'سفارش {order} لغو شد.', 'Order {order} was cancelled.'],
        'refund' => ['account', 'payments', 'bale', '/account/orders/{order}/',
            'بازگشت وجه', 'Refund', 'بازگشت {amount} تومان برای سفارش {order}، {status}.', 'Refund of {amount} toman for order {order}: {status}.'],
        'custom_stage' => ['account', 'custom_orders', 'bale', '/studio/design-requests/',
            'طراحی اختصاصی', 'Custom design', 'مرحلهٔ طراحی سفارش {order} به «{status}» تغییر کرد.', 'The design request for order {order} is now {status}.'],
        'seller_approved' => ['account', 'designers', 'bale', '/studio/become-designer/',
            'درخواست طراح شدن تأیید شد', 'Designer application approved', '{name}، درخواست شما تأیید شد.', '{name}, your application was approved.'],
        'seller_rejected' => ['account', 'designers', 'bale', '/studio/become-designer/',
            'درخواست طراح شدن رد شد', 'Designer application rejected', '{reason}', '{reason}'],
        'seller_repair' => ['account', 'designers', 'site', '/studio/become-designer/',
            'اصلاح درخواست طراح شدن', 'Application needs changes', '{reason}', '{reason}'],
        'seller_blocked' => ['account', 'designers', 'site', '/studio/become-designer/',
            'درخواست مسدود شد', 'Application blocked', 'برای پیگیری با پشتیبانی تماس بگیرید.', 'Contact support for assistance.'],
        'restock' => ['account', 'inventory', 'sms', '/products/{slug}/?color={color_key}&size={size_key}',
            'محصول موجود شد', 'Back in stock', '{name}، محصول {product} در رنگ {color} و سایز {size} موجود شد.', '{name}, {product} in {color}, size {size}, is back in stock.'],
        'question_answer' => ['account', 'messages', 'site', '/account/reviews/?tab=questions',
            'پاسخ پرسش', 'Question answered', 'به پرسش شما پاسخ داده شد.', 'Your question has been answered.'],
        'comment_result' => ['account', 'reviews', 'site', '/account/reviews/?tab=mine',
            'بررسی دیدگاه', 'Review decision', 'نتیجهٔ بررسی دیدگاه شما، {status}.', 'Your review is {status}.'],
        'draft_expiring' => ['account', 'products', 'site', '/studio/designs/drafts/{draft}/',
            'مهلت طرح نیمه‌تمام', 'Draft expiring', 'مهلت نگهداری طرح {draft} رو به پایان است.', 'Draft {draft} will expire soon.'],
        'design_review' => ['studio', 'reviews', 'bale', '/studio/products/',
            'بررسی طرح', 'Design review', 'نتیجهٔ بررسی، {status}.', 'Review result: {status}.'],
        'collection_review' => ['studio', 'reviews', 'bale', '/studio/collections/',
            'بررسی کالکشن', 'Collection review', 'نتیجهٔ بررسی، {status}.', 'Review result: {status}.'],
        'profile_review' => ['studio', 'reviews', 'bale', '/studio/settings/',
            'بررسی پروفایل', 'Profile review', 'نتیجهٔ بررسی، {status}.', 'Review result: {status}.'],
        'model_stopped' => ['studio', 'reviews', 'site', '/studio/designs/selling/',
            'توقف محصول', 'Product stopped', 'محصول «{name}» به‌دلیل غیرفعال شدن مدل «{model}» متوقف شد.',
            '“{name}” was stopped because the “{model}” model was disabled.'],
        'product_review' => ['studio', 'reviews', 'bale', '/studio/products/',
            'بررسی محصول', 'Product review', 'نتیجهٔ بررسی، {status}.', 'Review result: {status}.'],
        'custom_new' => ['studio', 'custom_orders', 'bale', '/studio/jobs/{job}/',
            'کار اختصاصی تازه', 'New custom work', 'کار {job} به شما ارجاع شد.', 'Job {job} was assigned to you.'],
        'custom_change' => ['studio', 'custom_orders', 'bale', '/studio/jobs/{job}/',
            'درخواست تغییر', 'Change requested', 'برای کار {job} تغییر خواسته شده است.', 'Changes were requested for job {job}.'],
        'custom_deadline' => ['studio', 'custom_orders', 'bale', '/studio/jobs/{job}/',
            'یادآوری مهلت', 'Deadline reminder', 'مهلت کار {job} رو به پایان است.', 'The deadline for job {job} is near.'],
        'custom_answer' => ['studio', 'custom_orders', 'site', '/studio/jobs/{job}/',
            'پاسخ پرسش', 'Question answered', 'گردالو به پرسش شما دربارهٔ کار {job} پاسخ داد.', 'Gerdalo answered your question about job {job}.'],
        'settlement' => ['studio', 'settlements', 'bale', '/studio/earnings/',
            'نتیجهٔ تسویه', 'Settlement', 'تسویهٔ {amount} تومان، {status}.', 'Settlement of {amount} toman: {status}.'],
        'bank_review' => ['studio', 'settlements', 'bale', '/studio/earnings/',
            'تغییر حساب بانکی', 'Bank account change', 'درخواست تغییر حساب بانکی شما {status}.', 'Your bank account change was {status}.'],
        'income_hold' => ['studio', 'settlements', 'bale', '/studio/earnings/',
            'نگه داشتن درآمد', 'Income on hold', 'درآمد در انتظار «{name}» نگه داشته شد. دلیل: {reason}', 'Pending income of “{name}” is on hold. Reason: {reason}'],
        'daily_sales' => ['studio', 'orders', 'site', '/studio/sales/',
            'خلاصهٔ فروش', 'Daily sales', 'امروز {count} فروش به مبلغ {amount} تومان داشتید.', 'Today you made {count} sales for {amount} toman.'],
        'rules' => ['studio', 'content', 'site', '/studio/terms/',
            'قوانین تازه', 'New rules', 'قوانین استودیو به‌روز شد.', 'Studio rules were updated.'],
        'training' => ['studio', 'content', 'site', '/studio/learn/',
            'آموزش تازه', 'New training', 'آموزش تازه در استودیو منتشر شد.', 'New training is available in the studio.'],
        'admin_paid' => ['admin', 'orders', 'bale', '/grdl-pnl/orders/{order}/',
            'سفارش پرداخت‌شده', 'Paid order', 'سفارش پرداخت‌شده برای بررسی ثبت شد.', 'Paid order requires attention.'],
        'admin_gateway_error' => ['admin', 'payments', 'bale', '/grdl-pnl/notifications/',
            'خطای پیاپی درگاه', 'Repeated gateway errors', 'خطای پیاپی درگاه برای بررسی ثبت شد.', 'Repeated gateway errors requires attention.'],
        'admin_sms_error' => ['admin', 'messages', 'bale', '/grdl-pnl/notifications/',
            'خطای پیاپی پیامک', 'Repeated SMS errors', 'خطای پیاپی پیامک برای بررسی ثبت شد.', 'Repeated SMS errors requires attention.'],
        'admin_late_payment' => ['admin', 'payments', 'bale', '/grdl-pnl/notifications/',
            'پرداخت دیرهنگام بدون موجودی', 'Late payment without stock', 'پرداخت دیرهنگام بدون موجودی برای بررسی ثبت شد.', 'Late payment without stock requires attention.'],
        'admin_slot_full' => ['admin', 'orders', 'bale', '/grdl-pnl/orders/{order}/',
            'بازهٔ پیک پر شده', 'Courier time is full', 'بازهٔ پیک سفارش {order} پر شده است. برای زمان تازه با مشتری هماهنگ کنید.', 'The courier time of order {order} is full. Agree a new time with the customer.'],
        'admin_payment_review' => ['admin', 'payments', 'bale', '/grdl-pnl/payments/',
            'پرداخت نیازمند بررسی', 'Payment needs review', 'پرداخت سفارش {order} نیازمند بررسی مالی است.', 'The payment of order {order} needs finance review.'],
        'admin_custom_overdue' => ['admin', 'custom_orders', 'bale', '/grdl-pnl/design-orders/{order}/',
            'کار اختصاصی بی‌پاسخ یا دیرشده', 'Overdue custom order', 'کار اختصاصی بی‌پاسخ یا دیرشده برای بررسی ثبت شد.', 'Overdue custom order requires attention.'],
        'admin_custom' => ['admin', 'custom_orders', 'site', '/grdl-pnl/design-orders/{order}/',
            'کار اختصاصی منتظر تیم', 'Custom work waits for the team', 'سفارش {order} در طراحی اختصاصی منتظر اقدام تیم است.', 'Custom design of order {order} waits for the team.'],
        'admin_hold' => ['admin', 'settlements', 'bale', '/grdl-pnl/settlements/',
            'توقف نظارتی', 'Review hold', 'توقف نظارتی برای بررسی ثبت شد.', 'Review hold requires attention.'],
        'admin_review' => ['admin', 'reviews', 'site', '/grdl-pnl/notifications/',
            'بررسی تازه', 'New review', 'بررسی تازه برای بررسی ثبت شد.', 'New review requires attention.'],
        'admin_message' => ['admin', 'messages', 'site', '/grdl-pnl/notifications/',
            'پیام تازه', 'New message', 'پیام تازه برای بررسی ثبت شد.', 'New message requires attention.'],
        'admin_question' => ['admin', 'reviews', 'site', '/grdl-pnl/reviews/?type=question',
            'پرسش تازه', 'New question', 'پرسش تازه برای بررسی ثبت شد.', 'New question requires attention.'],
        'admin_low_stock' => ['admin', 'inventory', 'site', '/grdl-pnl/notifications/',
            'موجودی کم', 'Low stock', 'موجودی کم برای بررسی ثبت شد.', 'Low stock requires attention.'],
        'admin_revision_overdue' => ['admin', 'orders', 'site', '/grdl-pnl/orders/{order}/',
            'مهلت اصلاح طرح تمام شد', 'Design revision overdue', 'مهلت اصلاح طرح سفارش {order} تمام شد. با مشتری تماس بگیرید یا سفارش را لغو کنید.',
            'The revision time of order {order} is over. Call the customer or cancel the order.'],
        'admin_delivery' => ['admin', 'orders', 'site', '/grdl-pnl/orders/{order}/',
            'تحویل بی‌پاسخ', 'Delivery awaiting response', 'تحویل بی‌پاسخ برای بررسی ثبت شد.', 'Delivery awaiting response requires attention.'],
        'admin_stop_request' => ['admin', 'designers', 'site', '/grdl-pnl/settlements/',
            'درخواست توقف فعالیت', 'Request to stop selling', 'یک طراح درخواست توقف فعالیت داده است.', 'A designer asked to stop selling.'],
        'admin_payout' => ['admin', 'settlements', 'site', '/grdl-pnl/settlements/',
            'درخواست تسویه', 'Payout request', 'درخواست تسویه برای بررسی ثبت شد.', 'Payout request requires attention.'],
    ];

    public static function templates(): array
    {
        $saved = DB::table('notice_templates')->pluck('body', 'event');
        $result = [];
        foreach (self::EVENTS as $event => [$group, $section, $channel, $path, $fa, $en, $text, $english]) {
            $result[$event] = compact('group', 'section', 'channel', 'path') + [
                'title' => ['fa' => $fa, 'en' => $en],
                'body' => isset($saved[$event]) ? json_decode($saved[$event], true) : ['fa' => $text, 'en' => $english],
            ];
        }
        return $result;
    }

    public static function placeholders(string $text): array
    {
        preg_match_all('/\{[a-z_]+\}/', $text, $tokens);
        $keys = array_unique($tokens[0]);
        sort($keys);
        return $keys;
    }

    public static function update(string $event, array $body): void
    {
        $definition = self::EVENTS[$event] ?? abort(404);
        foreach (['fa', 'en'] as $index => $lang) {
            if (self::placeholders($body[$lang]) !== self::placeholders($definition[6 + $index])) {
                throw ValidationException::withMessages([$lang => 'placeholders']);
            }
        }
        DB::table('notice_templates')->updateOrInsert(['event' => $event], ['body' => json_encode($body, JSON_THROW_ON_ERROR)]);
    }
}
