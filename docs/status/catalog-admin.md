# پنل ادمین کاتالوگ — ۲۰۲۶-۱۱-۲۸

دامنه قرارداد خوانده‌شده فقط ۵.۴، ۵.۱۰ و ۵.۱۷ به‌همراه `docs/decisions.md` است. پیاده‌سازی روی layout، جدول‌های MUI، فرم‌ها، sidebar و PermissionCatalog موجود انجام می‌شود.

## زیربرش ۱ — دسته‌بندی و زبان‌ها

وضعیت: تکمیل و سبز.

- API ادمین دسته‌بندی: فهرست pagination‌دار و جستجو، مشاهده، ایجاد و ویرایش؛ وضعیت فعال، ترتیب و ترجمه‌های همه زبان‌های فعال. نام، slug، توضیحات و توضیحات چاپ ذخیره می‌شوند. slug در هر زبان یکتا و محتوای script/event/javascript رد می‌شود.
- API ادمین زبان: فهرست، افزودن، ویرایش نام/کد/جهت/ترتیب/وضعیت، تعیین پیش‌فرض و حذف زبان بدون محتوا. تغییر کد ترجمه‌ها و پیش‌فرض را بدون orphan به کد جدید منتقل می‌کند. پیش‌فرض قابل غیرفعال یا حذف نیست.
- مجوزهای مستقل view/create/update/delete در PermissionCatalog و middleware بک‌اند ثبت شدند؛ مهمان ۴۰۱ و ادمین فاقد هر مجوز ۴۰۳ می‌گیرد.
- صفحات `/grdl-pnl/catalog/categories` و `/grdl-pnl/catalog/languages` در layout و sidebar مجوزمحور موجود ساخته شدند. فرم ترجمه tab‌دار، نشان ترجمه ناقص، خطای متصل به فیلد، loading/error/retry/success و چیدمان responsive/RTL/LTR دارد.
- تست: کل backend، ۴۳ تست و ۳۸۲ assertion؛ frontend، ۳۰ تست Node شامل حالت loading/success/error و خطای دقیق فیلد؛ lint و build موفق.

زیربرش ۲ تا سبز و commit شدن این بخش شروع نشده است.

commitهای checkpoint: backend `ad8d107` و frontend `7e8c51f`.

## زیربرش ۲ — محصول و variant

وضعیت: تکمیل و سبز.

- فهرست محصولات با جستجو، فیلتر دسته و وضعیت و pagination؛ فرم دو‌زبانه عنوان/slug/rich text، دسته، قیمت پایه و تخفیف تومان، وضعیت ساده و تاریخ انتشار.
- sanitization سمت سرور با allowlist محدود و رد script/event/javascript/data؛ slug در هر زبان یکتا است.
- قفل خوش‌بینانه محصول و variant با version/CAS و پاسخ 409 برای ذخیره stale.
- variant دو‌زبانه با SKU یکتا، قیمت، active و ترکیب رنگ/سایز/مدل؛ موجودی فقط از فرم و endpoint جدا با علت اجباری تغییر می‌کند و actor/before/after/delta/reason ثبت و نمایش داده می‌شود.
- مجوزهای مستقل `catalog.products.*`، `catalog.variants.*` و `catalog.inventory.adjust` روی backend و sidebar/actionهای frontend اعمال شدند.
- تست: backend ۴۶ تست و ۴۲۷ assertion؛ frontend ۳۲ تست Node، lint و build موفق. تست‌های validation، 401/403، دو زبان، ذخیره stale، موجودی هم‌زمان، قید DB غیرمنفی، خطای متصل به فیلد و query ثابت سبزند.
- seeder نمایشی حذف یا ویرایش نشد.

commitهای checkpoint: backend `5438f99` و frontend `9ce3a48`.

## زیربرش ۳ — تصاویر

وضعیت: تکمیل و سبز.

- API و کنترل‌های فرم محصول برای بارگذاری اصلی/جانبی، جایگزینی، حذف، تغییر ترتیب و تعیین تصویر اصلی؛ alt برای همه زبان‌های فعال و نشان ترجمه ناقص.
- MIME واقعی با finfo و ساختار تصویر با getimagesize بررسی می‌شود؛ فقط JPG/PNG/WEBP با پسوند منطبق پذیرفته می‌شود. نام UUID و مسیر کنترل‌شده است و metadata خصوصی ذخیره‌سازی در پاسخ افشا نمی‌شود.
- سقف configurable پیش‌فرض ۵MB و ۶۰۰۰×۶۰۰۰ و thumbnail WEBP با عرض حداکثر ۶۴۰px/کیفیت ۸۲، با استفاده از Intervention موجود پروژه. این سقف در decisions.md «پیشنهادی، مصوب نیست» ثبت شد.
- حذف تصویر اصلی باعث main_image_url=null و نمایش placeholder موجود می‌شود؛ جایگزینی فایل قبلی را پس از commit پاک می‌کند. API محصول تصویر اصلی را فقط یک‌بار و با alt محلی برمی‌گرداند.
- مجوزهای مستقل `catalog.images.view/manage` در backend اعمال شدند.
- تست: backend ۴۹ تست و ۴۷۱ assertion؛ frontend ۳۳ تست Node؛ lint و build موفق. فایل جعلی، پسوند ناسازگار، حجم و ابعاد، script در alt، cross-product reorder، جایگزینی/حذف، دو زبان و 401/403 پوشش داده شده‌اند.
- seeder نمایشی حذف یا ویرایش نشد.

commitهای checkpoint: backend `928c4c2` و frontend `761d3e0`.
