# B02a — ممیزی پیش از ساخت — ۲۰۲۶-۱۱-۲۸
فقط قرارداد ۱.۱۱ (خطوط ۵۱۳–۵۲۹)، ۵.۱۷ (۱۴۵۸–۱۴۶۸) و docs/decisions.md خوانده شد.
سه مخزن clean: root 07887ba، backend 6054f13، frontend d01d236؛ شاخه codex/product-detail.

- backend: config/app.php دارای locale=fa، fallback_locale=en و supported_locales=[fa,en] است. SetLocale موجود، زبان را از پارامتر مسیر lang می‌گیرد؛ در Auth/Users/Media استفاده می‌شود و زبان ناشناخته را ۴۰۴ می‌کند. مسیرهای Catalog فعلی lang ندارند. جدول/مدل زبان یا ترجمه داینامیک در migrationها و مدل‌ها یافت نشد. تنظیم fallback مربوط پیام‌های Laravel با fallback محتوای جدید یکی فرض نمی‌شود.
- frontend: next-intl، i18n/routing.js با fa/en و defaultLocale=fa، request.js، فایل‌های dictionaries/fa و en، LanguageSwitcher و RTL در layout و MUI موجودند؛ بازسازی نمی‌شوند. API کاتالوگ تاکنون locale ارسال نمی‌کند.
- دسته name/slug؛ محصول name/title/description/slug؛ variant دارای color/size/model نمایشی است. product_type شناسه فیلتر است و تغییرش معنا و فیلتر را می‌شکند؛ برچسب‌های variant و alt تصویر ترجمه‌پذیر می‌شوند، SKU و نوع محصول ثابت می‌مانند.

طرح: جدول زبان و جدول عمومی ترجمه با FK واقعی به مالک (محصول/دسته/variant/تصویر)، یک مالک در هر ردیف، یکتایی slug در نوع موجودیت+زبان. expand/backfill بدون حذف ستون قدیمی؛ ستون قدیمی فقط پل سازگاری داده‌های بدون ترجمه است. API کاتالوگ پارامتر query به نام locale می‌گیرد؛ نبود آن پیش‌فرض، نامعتبر/غیرفعال ۴۰۴. fallback هر فیلد جدا و با translation_fallback در پاسخ. شمار query مستقل از تعداد ترجمه‌ها؛ یک query ثابت برای اعتبارسنجی زبان افزوده می‌شود، انتظار عددی تست قدیمی با توضیح اصلاح خواهد شد.

## نتیجه اجرا

وضعیت: تکمیل و سبز.

- مدل زبان با fa/en فعال، جهت، ترتیب و language_settings.default_code؛ تغییر پیش‌فرض ممکن و حذف/غیرفعال‌کردن پیش‌فرض در سطح مدل و دیتابیس ممنوع است. پنل و endpoint نوشتن ساخته نشد.
- مدل عمومی content_translations با مالک دقیق محصول/دسته/variant/تصویر، FK و cascade؛ slug در entity_type+locale یکتا. ارتباط‌های Eloquent به موجودیت اصلی نیز ثبت شد.
- expand/backfill روی name/title/description/slug، category name/slug، variant color/size/model و image alt؛ هیچ ستون قدیمی حذف نشد. تست قبل/بعد تمام مقادیر و count را مقایسه می‌کند.
- قرارداد API: query parameter به نام locale؛ نبود آن پیش‌فرض DB، ناشناخته/غیرفعال/خالی/آرایه‌ای ۴۰۴. پاسخ locale، fallback_locale و translation_fallback دارد. GET /api/v1/languages فقط فعال‌ها را مرتب برمی‌گرداند.
- لیست/جزئیات/جست‌وجو/دسته/variant/تصویر/مرتبط ترجمه و fallback فیلدی دارند. slug ابتدا زبان درخواستی و بعد پیش‌فرض است. فرانت locale مسیر را می‌فرستد و تعویض زبان جزئیات را از default_slug حل می‌کند.
- Seeder دوزبانه است؛ demo-product-3 ترجمه en ندارد و ناموجود است. MySQL موقت: ۱۲ محصول، ۴۸ variant، fallback و guard موفق؛ دیتابیس موقت حذف شد.
- تست‌ها: backend ۴۰/۳۳۴؛ frontend ۲۷؛ lint/build؛ مرورگر واقعی en/1440 و fa/375 و regression لیست هر دو زبان موفق. شمار query ثابت: فهرست و دسته ۳، جزئیات ۶.
- commitها: backend `744ac7c` و frontend `02a8ec1`.
