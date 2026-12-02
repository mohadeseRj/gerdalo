# مدل دامنه کاتالوگ
## موجود
products: id، name، slug یکتا، published_at اختیاری و indexدار، created_at، updated_at. این جدول فعلاً فقط metadata انتشار است؛ زمان آینده/خالی عمومی نیست.
## ارتباط‌های برنامه‌ریزی‌شده (هنوز ساخته نشده)
- دسته‌بندی: catalog_categories؛ product_models.category_id به دسته متصل می‌شود.
- مدل کالا: product_models برای کالای خام (مثلاً ماگ)؛ products.product_model_id با FK پس از آماده‌شدن مدل اضافه می‌شود.
- variant: catalog_variants با product_model_id، SKU یکتا، ویژگی‌ها، قیمت صحیح تومان و موجودی غیرمنفی. هر مدل چند variant دارد؛ قیمت/موجودی روی products تکرار نمی‌شود.
- طراح: products.designer_id به کاربر/پروفایل طراح؛ هنوز متصل نیست.
- طرح: products.design_id و نسخه طرح به دامنه طرح پس از B03؛ هنوز متصل نیست. محصول منتشرشده ترکیب مدل خام و طرح است، نه خود variant.
- تغییر موجودی: inventory_changes با variant، مقدار قبلی/جدید، عامل و زمان؛ تغییرات ادمین در transaction و همراه lock ثبت می‌شوند.
افزودن FKها به محصولات موجود ابتدا nullable و سپس backfill/اعتبارسنجی می‌شود؛ داده واقعی بررسی نشده و migration عملیاتی اجرا نمی‌شود.

## دسته‌بندی (در حال ساخت)
catalog_categories: id، name، slug یکتا، created_at و updated_at؛ مدل Category و GET/POST /api/v1/categories افزوده شده‌اند. POST به مجوز catalog.categories.create نیاز دارد؛ تست ادمین هنوز 403 است، بنابراین API ایجاد تأیید نشده. دسته‌ها هنوز به مدل کالا/محصول وصل نیستند.

## پایه ذخیره‌سازی variant (ناتمام)
product_models: id، category_id FK با restrict delete، name، slug یکتا، timestamps.
catalog_variants: id، product_model_id FK با restrict delete، sku یکتا، price_toman unsigned bigint، stock unsigned integer، timestamps.
مدل Eloquent فعلاً قیمت و موجودی صحیح غیرمنفی را کنترل می‌کند؛ API/audit و تضمین مستقل DB هنوز تکمیل نشده. این جداول هنوز به products وصل نشده‌اند و migration فقط در تست اجرا شده است.

## API و audit موجودی
catalog_variants اکنون is_active و version دارد. inventory_changes شامل variant_id و actor_id (FK)، before/after/delta، reason و timestamps است. موجودی اولیه و تغییرات API transaction مشترک دارند. PATCH به version نیاز دارد؛ تعارض 409. محدودیت غیرمنفی SQLite با trigger و سایر driverها با CHECK است. API ادمین در /api/v1/admin/variants قرار دارد؛ محصولات عمومی هنوز به این جدول متصل نشده‌اند.

## انتشار ترجمهٔ کاتالوگ

`content_translations.status` یکی از `draft` و `published` است و `published_at` اختیاری است. کلید یکتای مالک و زبان حفظ می‌شود. migration ابتدا ستون‌ها را اضافه می‌کند و سپس وضعیت ترجمه‌های موجود را به `published` تغییر می‌دهد. ترجمهٔ جدید در سطح دیتابیس به‌طور پیش‌فرض پیش‌نویس است.

`App\Services\ContentLocale` زبان فعال درخواست، شرط زمان و وضعیت ترجمه، و زبان‌های واقعاً منتشرشده را تعیین می‌کند. ابتدا شرط انتشار مالک اعمال می‌شود. برای محصول، وضعیت کلی، نمایش‌پذیری و موعد انتشار کلی از محصول می‌آید. برای دسته، فعال‌بودن و موعد اختیاری از خود دسته می‌آید. فهرست، جزئیات و محصولات مرتبط از یک پرس‌وجوی محصول استفاده می‌کنند. نبود ترجمهٔ قابل نمایش برای دسته، شناسه و برچسب دسته را از نتیجهٔ محصول کنار می‌گذارد و روی نمایش محصول اثری ندارد.

هر نوع مالک ترجمه با کلید خارجی و قید مالک واحد به جدول ترجمه متصل است. پرس‌وجوی عمومی ابتدا قواعد کلی همان مالک را اعمال می‌کند و سپس از اتصال ترجمه و فهرست زبان‌های قابل نمایش در `ContentLocale` استفاده می‌کند. جست‌وجوی slug در ترجمهٔ زبان درخواست انجام می‌شود. انتخاب‌گر محصول با شناسهٔ پایدار فقط slug زبان مقصد را از مسیر عمومی همان زبان می‌گیرد.

## Collection و Tag محصولات

- `catalog_collections` مالک اختیاری دارد. مقدار خالی متعلق به ادمین است. `catalog_tags` همیشه مالک طراح دارد. هر دو وضعیت فعال، محدودیت مستقل ادمین، نسخه و زمان حذف نرم دارند. Collection تصویر و ترتیب نمایش دارد.
- `content_translations` شناسهٔ Collection و Tag را با قید یک مالک نگه می‌دارد. کلید یکتای slug برای طراح به نوع، شناسهٔ طراح و زبان محدود است. Collection ادمین یک محدودهٔ مشترک بین زبان‌ها دارد.
- `catalog_collection_product` و `catalog_tag_product` کلید مرکب مالک و محصول دارند. ترتیب عضویت روی ارتباط Collection ثبت می‌شود. کنترل مالکیت، سقف و نسخه پیش از نوشتن و در تراکنش اجرا می‌شود.
- خروجی عمومی با `ContentLocale` و `ProductOffer` محاسبه می‌شود. شاخهٔ طراح به ترجمهٔ منتشرشدهٔ slug پروفایل در همان زبان هم نیاز دارد. شمارندهٔ پنل محصولات قابل نمایش در زبان انتخاب‌شده را از کل اعضا جدا می‌کند.
