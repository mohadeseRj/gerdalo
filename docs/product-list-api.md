# API عمومی فهرست محصولات
GET /api/v1/products

پارامترها: page (۲۴ مورد در صفحه)، q (نام یا عنوان، wildcard کاربر literal است)، category_id، type (product_type مدل)، sort=price_asc|price_desc|newest|discount. پیش‌فرض newest؛ rating پذیرفته نیست. فیلترها هم‌زمان اعمال می‌شوند؛ tie با published_at و id نزولی شکسته می‌شود.
خروجی: main_image_url (آدرس پیش‌نمایش عمومی، nullable)، name/title/slug، category_id/category_name، product_type، currency=TOMAN، original_price، final_price، price (برابر نهایی)، discount_percent، discount_amount، has_discount. تصویر باید از asset عمومی تأمین شود؛ فایل اصلی طرح در این فیلد قرار نگیرد.
قیمت پایه حداقل price_toman از variantهای فعال مدل است؛ موجودی صفر مانع نمایش نیست. بدون variant فعال، قیمت‌ها null هستند. درصد تخفیف صحیح محصول ۰ تا ۱۰۰ است؛ مبلغ تخفیف نیم‌به‌بالا گرد و فقط از پایه کم می‌شود. ListingPrice تنها تعریف محاسبه است و مرتب‌سازی نیز همان عبارت را استفاده می‌کند. مرتب‌سازی discount بر درصد نزولی است. قیمت null در مرتب‌سازی قیمت در انتها قرار دارد.
محصولات قدیمی بدون اتصال مدل همچنان با metadata و قیمت null برمی‌گردند؛ migration افزایشی داده قبلی را حدس نمی‌زند. API مدیریت تصویر/تخفیف و فرانت جزو این تغییر نیستند.
