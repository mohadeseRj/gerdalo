## وضعیت جاری — دسترسی local پنل ادمین — ۲۰۲۶-۱۱-۲۸
پنل کاتالوگ کامل است. دیتابیس local migrate شد و یک super-admin فعال/تأییدشده با ۵۷ مجوز ساخته و ورود واقعی API تأیید شد. رمز plaintext فقط یک‌بار در ترمینال نمایش داده شد و در Git یا env ذخیره نشد.
شروع سه مخزن clean: root c35c053، backend 744ac7c، frontend 02a8ec1؛ شاخه codex/product-detail. فقط قرارداد ۵.۴، ۵.۱۰، ۵.۱۷ و docs/decisions.md خوانده شد. گزارش در docs/status/catalog-admin.md است.

## وضعیت جاری — پایان B00a — ۲۰۲۶-۱۱-۱۸

B00a: ثبت baseline پایان یافت؛ بک‌اند سبز نیست. طبق دستور صریح کاربر شکست‌های قبلی ثبت و اصلاح نشدند. این وضعیت جایگزین checkpointهای ناتمام پایین است؛ B00 هنوز کامل نیست.

- vendor و vendor/autoload.php موجودند و اجرای suite کارکرد autoload را تأیید کرد؛ dump-autoload لازم نبود.
- git --no-pager status --short در backend خروجی خالی داشت؛ vendor در تغییرات نیست. git check-ignore vendor/autoload.php نیز ignored بودن را تأیید کرد. شاخه codex/b00a-baseline؛ بدون commit.
- phpunit.xml صریحاً testing، sqlite و :memory: را تنظیم کرده؛ pdo_sqlite و sqlite3 موجودند و bootstrap/cache/config.php وجود ندارد. از .env.example حدس زده نشد.
- دستور اجرا در backend: متغیرهای فرآیند APP_ENV=testing، DB_CONNECTION=sqlite، DB_DATABASE=:memory: و DB_URL خالی، سپس php artisan test. هیچ دیتابیس واقعی یا production استفاده نشد.
- نتیجه واقعی: **۱۳ تست؛ ۷ موفق، ۶ ناموفق؛ ۱۹ assertion؛ زمان ۱٫۴۴ ثانیه؛ exit code 1**. مانع محیطی قبلی رفع شده و تست‌ها اجرا شدند.
- شش شکست همگی در tests/Feature/BlogApiTest.php: categories index returns success (خط 57)، category crud (68)، tags index and create (92)، blog crud with category and tags (122)، blog index filtered by category (155)، blog create accepts persian and english titles (174).
- علت مشاهده‌شده: HTTP 403 به‌جای 200 برای فهرست‌ها و 201 برای ایجاد. ریشه دقیق رد دسترسی بررسی نشده؛ اشکال قطعی کد یا تست ادعا نمی‌شود. هیچ کد یا تستی برای رفع آن تغییر نکرد.
- تست عدم احراز هویت Blog، چهار تست PublicSeo و دو Example موفق‌اند. فرانت در اجرای قبلی lint و build موفق داشت.
- بررسی نهایی Git بک‌اند clean؛ تغییر این نوبت فقط گزارش پیشرفت است. هیچ استقرار یا عملیات مالی انجام نشد.
- زیربرش بعدی: **B00b — تطبیق بندهای قرارداد**؛ شروع نشده و در انتظار تأیید کاربر است.

### گزارش‌های تاریخی (وضعیت‌های ناتمام زیر با نتیجه بالا جایگزین شده‌اند)

# پیشرفت گردالو

## B00a — Git و baseline — ۲۰۲۶-۱۱-۱۸

وضعیت: در حال بررسی؛ هنوز تکمیل نشده.
ورودی: سه مخزن موجود، build plan و lockfileها.
خروجی: ثبت وضعیت اولیه Git و نتیجه واقعی typecheck/build/test.
وابستگی: ابزارهای محلی و دیتابیس تست ایزوله.
معیار پذیرش: ثبت baseline قابل تکرار و تفکیک خطاهای قبلی؛ عبور فقط پس از موفقیت بررسی‌ها.

### وضعیت اولیه
| مخزن | branch | HEAD | تغییرات اولیه |
|---|---|---|---|
| gerdalo | codex/docs-setup | 908ba52 | اشاره‌گر backend و frontend تغییر کرده؛ staged خالی |
| backend | master | 0652a57 | clean؛ staged خالی |
| frontend | master | ab87327 | clean؛ staged خالی |

چهار بررسی status/log/diff --stat/diff --cached --stat انجام شد (برای مخزن اصلی طی همین گفتگو). همه کد صفر؛ خروجی خالی موفق است. diff کامل اجرا نشد. تغییرات اولیه حفظ شدند؛ commit/reset/stash انجام نشد.
برای هر دو زیرمخزن branch مستقل codex/b00a-baseline ساخته شد؛ مخزن اصلی روی codex/docs-setup باقی ماند.

### محیط و بررسی‌ها
- composer.lock و package-lock.json موجود؛ vendor/autoload.php و node_modules موجود.
- PHP محلی مسیر نسخه 8.4.26 و Node مسیر node-v22؛ نسخه اجرایی هنوز ثبت نشده.
- lint فرانت فقط tsc --noEmit است و ESLint محسوب نمی‌شود.
- phpunit.xml از testing و SQLite :memory: استفاده می‌کند؛ config cache موجود نیست.
- تست، typecheck و build: در انتظار اجرا.
- هیچ استقرار یا عملیات مالی انجام نشده؛ قرارداد برای این زیربرش خوانده نشده است.

قدم بعدی: اجرای baseline؛ در صورت خروج غیرصفر یا timeout طبق دستور کاربر توقف، بدون ورود به B00b.

## checkpoint اجرای B00a — ۲۰۲۶-۱۱-۱۸

- status/log پنج commit/diff کامل/diff cached هر سه مخزن بررسی شد. HEAD و تغییرات اولیه همان جدول بالا است؛ زیرمخزن‌ها اکنون روی codex/b00a-baseline و clean هستند. شاخه اصلی codex/docs-setup است.
- PHP 8.4.26، Node v22.23.2؛ config cache بک‌اند وجود ندارد.
- npm.cmd run lint: موفق (exit 0، فقط TypeScript).
- npm.cmd run build: موفق (exit 0، Next 16.1.6).
- php artisan test با APP_ENV=testing، DB_CONNECTION=sqlite و DB_DATABASE=:memory: شکست خورد (exit 1): Trait Spatie\Permission\Traits\HasRoles یافت نشد. تست Unit اولیه موفق بود؛ suite کامل نشده.
- علت: vendor با composer.lock هماهنگ نبود؛ بسته spatie/laravel-permission در lock ثبت شده ولی نصب نبود.
- composer install --dry-run --no-scripts --no-interaction: exit 0؛ نیاز به ۳ نصب و ۴۱ همگام‌سازی نسخه با lock موجود. دسترسی Packagist timeout داشت.
- composer install --no-interaction --no-scripts --prefer-dist با مجوز خارج sandbox اجرا شد؛ دریافت و استخراج ۴۴ بسته تمام شده و فایل HasRoles موجود است. آخرین وضعیت: Generating optimized autoload files؛ فرآیند هنوز پایان نیافته و موفقیت نصب یا تست مجدد تأیید نشده است.
- تغییر کد، lockfile، commit، reset، stash، استقرار و عملیات مالی انجام نشده. فایل progress قبلی حفظ و این گزارش افزوده شد.
- امنیت/حریم خصوصی: تست با دیتابیس در حافظه؛ هیچ داده واقعی بررسی یا منتشر نشد. migration عملیاتی، E2E، عملکرد و دسترس‌پذیری برای این بررسی محیط نامرتبط‌اند؛ پذیرش محصول ادعا نمی‌شود.
- وضعیت B00a: ناتمام؛ B00b و B00c شروع نشده‌اند. متن قرارداد خوانده نشده است.
- ادامه: ابتدا پایان فرآیند Composer (session 68997 در همین نشست) را بررسی کن؛ سپس در backend با متغیرهای محیطی testing/sqlite/:memory: دستور php artisan test را دوباره اجرا کن و خطاهای احتمالی را رفع کن. پس از سبزشدن baseline، تطبیق قرارداد را به‌صورت قطعه‌ای در B00b شروع کن.

## PRODUCTS-01 — ۲۰۲۶-۱۱-۱۸
دامنه طبق درخواست کاربر فقط قرارداد بخش ۱.۲ خطوط ۱۸۷–۲۱۴؛ ممیزی در docs/status/products.md. بررسی Git کامل هر سه مخزن پیش از ویرایش انجام شد: root codex/docs-setup@908ba52، backend codex/b00a-baseline@0652a57، frontend codex/b00a-baseline@ab87327؛ تغییرات اولیه pointerها و progress حفظ شدند.
ورودی/پذیرش پیش از کدنویسی در status ثبت شد. ماژول Catalog با migration افزایشی metadata انتشار و GET /api/v1/products ساخته شد؛ UI و مدل کامل تجارت ساخته نشده‌اند.
تست با APP_ENV=testing، DB_CONNECTION=sqlite، DB_DATABASE=:memory: و DB_URL خالی: ۹ موفق، ۶ شکست baseline در BlogApiTest (403)، ۳۳ assertion، ۱۸٫۱۱ ثانیه، exit 1. دو تست PRODUCTS-01 موفق‌اند؛ شکست‌های قبلی مطابق دستور قبلی اصلاح نشدند. هیچ migration روی دیتابیس واقعی اجرا نشد.
امنیت: پیش‌نویس و آینده در API عمومی پنهان و page اعتبارسنجی شد. حریم خصوصی: فقط id/name/slug خروجی؛ هیچ فایل خصوصی. migration: ایجاد جدول جدید فقط تست؛ وجود داده واقعی بررسی نشده. E2E/دسترس‌پذیری: هنوز UI ندارد؛ عملکرد تحت بار اندازه‌گیری نشده. frontend تغییر نکرد، build قبلی معتبر برای کد بدون تغییر؛ تست PHP کد جدید را بارگذاری کرد.
گام بعد: اتصال صفحه و تکمیل metadata کارت با تعیین واحد قیمت؛ فعلاً زیربرش بعدی شروع نشده، suite عمومی همچنان به‌دلیل شش شکست قبلی سبز نیست.

## B02 categories — checkpoint ناتمام — ۲۰۲۶-۱۱-۱۸
- commit کد PRODUCTS-01: backend 880eb95 روی codex/b00a-baseline؛ commit ممیزی: root 7c7ee4d روی codex/docs-setup. pointerهای اولیه و progress دارای سابقه در commit وارد نشدند. root commit پس از رفع محدودیت sandbox با مجوز انجام شد.
- docs/domain-model.md ساختار products و FKهای برنامه‌ریزی‌شده را ثبت می‌کند. docs/decisions.md سه تصمیم قیمت/موجودی/رزرو را با وضعیت مصوب ثبت کرده؛ B05 شروع نشده.
- زیربرش فعلی: مدل catalog_categories با id/name/slug یکتا/timestamps؛ API عمومی فهرست و API ایجاد محافظت‌شده. ورودی name/slug؛ پذیرش: فهرست مهمان، منع ایجاد مهمان و فاقد مجوز، ایجاد ادمین مجاز و رد slug تکراری. CRUD کامل و ترجمه هنوز ساخته نشده.
- دو تست اولیه فهرست و منع مهمان موفق بودند (۵ assertion). سپس تست ادمین افزوده شد؛ fixture با ستون‌های اجباری display_name/group تطبیق داده شد (اصلاح داده تست، نه حذف assertion).
- آخرین اجرای CatalogCategoryTest|ProductIndexTest|PublicSeoTest در testing/sqlite/:memory: با DB_URL خالی: ۸ موفق، ۱ ناموفق، ۳۰ assertion، ۰٫۷۶ ثانیه. ادمین دارای مجوز catalog.categories.create همچنان FORBIDDEN می‌گیرد. slug تکراری به‌دلیل شکست قبل از آن هنوز تأیید نشده.
- تلاش‌ها: افزودن مجوز به PermissionCatalog؛ تازه‌خوانی کاربر/رابطه permissions؛ پاک‌سازی PermissionRegistrar cache. خطا باقی است. ریشه دقیق مشخص نیست؛ نیاز به بررسی guard و مدل سفارشی Permission/Gate دارد. کد و تست ناتمام commit نشده‌اند.
- طبق دروازه توقف و رفع: مدل کالا، variant، قیمت/موجودی و تکمیل UI شروع نشده‌اند. برای ادامه ابتدا همین دسترسی رفع و تست موفق شود؛ تأیید کاربر برای ادامه بررسی پس از تلاش‌های ناموفق درخواست شده است.
- امنیت: guest ممنوع؛ مسیر ادمین fail-closed. دیتابیس عملیاتی تغییر نکرد؛ تست‌ها SQLite حافظه‌ای. frontend دست‌نخورده؛ UI/E2E و عملکرد هنوز ارزیابی نشده‌اند.

## رفع ریشه‌ای 403 — ۲۰۲۶-۱۱-۱۸
وضعیت فعلی جایگزین checkpoint توقف قبلی است: کل suite سبز، ۱۸ تست و ۸۰ assertion، ۱٫۹۱ ثانیه، exit 0؛ SQLite حافظه‌ای، APP_ENV=testing و DB_URL خالی.
علت مشترک محیطی: composer install --no-scripts باعث باقی‌ماندن bootstrap/cache/packages.php و services.php قدیمی شد؛ Spatie PermissionServiceProvider در آن‌ها نبود. middleware واقعی از user->canAny استفاده می‌کند و بدون provider، اتصال PermissionRegistrar به Gate ثبت نمی‌شد. php artisan package:discover در محیط testing مشکل را رفع کرد و تست دسته‌بندی بدون دورزدن middleware سبز شد. فایل‌های cache تولیدشده commit نمی‌شوند. پس از نصب --no-scripts اجرای package:discover لازم است.
علت مستقل fixture بلاگ: فقط User با type=admin ساخته می‌شد؛ role_ids=[] هیچ مجوز Spatie ایجاد نمی‌کند و RefreshDatabase خودکار seeder اجرا نمی‌کند. اکنون RolesAndPermissionsSeeder پیش از ساخت کاربر اجرا و content-editor به او اختصاص می‌یابد؛ پیش از ساخت کاربر تا seeder خودکار super-admin ندهد. برای سناریوی حذف فقط blog.categories.delete اضافه شد، چون content-editor مجوز حذف ندارد. هیچ مجوز production یا middleware تغییر نکرد. assertion published_at قبلاً روی TestResponse فراخوانی می‌شد؛ به PHPUnit TestCase منتقل شد با همان شرط not-null.
تست دسته‌بندی همچنان ابتدا ادمین فاقد مجوز را 403 و مهمان را 401 بررسی می‌کند و سپس ایجاد مجاز و slug تکراری را می‌سنجد. شکست‌های قدیمی بلاگ نیز همگی رفع شدند.
زیربرش بعد: B02 مدل کالا/variant؛ ورودی category/model/SKU/قیمت صحیح تومان/موجودی غیرمنفی. پذیرش: FK و SKU یکتا، منع مقادیر منفی، audit تغییر موجودی و دسترسی ادمین. B05 ممنوع و شروع نشده.

## B02 variant — checkpoint پایه ذخیره‌سازی
پس از commit سبز d193806، product_models و catalog_variants و مدل‌های Eloquent اضافه شدند. رابطه category→model→variant، SKU یکتا، قیمت صحیح تومان و موجودی اولیه موجود است. تست جدید persistence و رد قیمت منفی/اعشاری را پوشش می‌دهد. کل suite: ۱۹ موفق، ۸۵ assertion، ۱٫۴۶ ثانیه، exit 0، SQLite حافظه‌ای.
این زیربرش هنوز کامل نیست: API مدیریت، audit موجودی، lock هم‌زمانی، تست SKU تکراری/FK/موجودی منفی و محدودیت DB مستقل از Eloquent باقی است؛ unsigned در SQLite مانع عدد منفی نیست. هیچ endpoint نوشتن variant منتشر نشده است. تغییرات variant هنوز commit نشده‌اند. تکمیل API و audit پیش از استفاده عملیاتی الزامی است؛ B05 شروع نشده.

## Variant admin — ۲۰۲۶-۱۱-۲۰
Commitهای ساخته‌شده پس از 0652a57 بررسی شدند: هیچ فایل vendor یا bootstrap/cache در آن‌ها نیست. یادداشت نصب در docs/backend-setup.md ثبت شد.
ورودی API: POST /api/v1/admin/variants شامل model/SKU/price_toman/stock/reason؛ PATCH همان مسیر با id و version اجباری، فیلدهای قابل تغییر و reason اجباری برای stock. مجوز catalog.variants.manage و admin فعال لازم است. فعال/غیرفعال با is_active.
ذخیره variant و audit در یک transaction است. audit شامل actor_id، before، after، delta، reason و زمان؛ موجودی اولیه نیز ثبت می‌شود. optimistic compare-and-swap با version از lost update جلوگیری می‌کند؛ ویرایش قدیمی 409 می‌دهد. ثبت تغییر بدون تغییر مقدار audit جدید ایجاد نمی‌کند.
قید DB: SQLite از trigger پیش از INSERT/UPDATE برای منع مقادیر منفی استفاده می‌کند؛ سایر driverها CHECK دارند. آزمون مستقیم SQL برای موجودی منفی موفق است. migration قبلاً commit یا عملیاتی نشده بود؛ همان migration پایه تکمیل شد. اجرای production انجام نشده.
تست کامل روی SQLite حافظه‌ای: ۲۲ موفق، ۱۰۴ assertion، ۱۹٫۵۴ ثانیه، exit 0. موفق/خطا/مجوز/slug SKU تکراری/قیمت اعشاری/موجودی منفی/دلیل اجباری/فعال‌سازی و غیرفعال‌سازی پوشش دارند. رقابت نسخه‌ها با دو درخواست دارای version یکسان پوشش دارد؛ تست چندپردازشی واقعاً موازی و اجرای CHECK روی MySQL هنوز انجام نشده و ادعای تأیید آن‌ها نداریم.
B05 شروع نشده. frontend تغییر نکرد. داده واقعی و migration عملیاتی استفاده نشد. این checkpoint جایگزین وضعیت ناتمام API قبلی است، اما تأیید هم‌زمانی چندپردازشی همچنان باقی است.

## PRODUCTS-02 — شروع ۲۰۲۶-۱۱-۲۰
کار باز اجباری پیش از B05c: آزمون چندپردازشی تغییر موجودی روی نمونه تست ایزوله از موتور واقعی پروژه (MySQL)، شامل رقابت، rollback و audit. روی production اجرا نشود. .env فعلی DB_CONNECTION=mysql دارد (sqlite کامنت است)؛ fallback فایل config/database.php برابر sqlite و phpunit برابر SQLite حافظه‌ای است. هیچ اتصال واقعی انجام نشد.
ورودی API: q، category_id، type، sort و page. پذیرش: تصویر/نام/قیمت تومان/تخفیف/دسته، جستجوی نام و عنوان، فیلتر ترکیبی، چهار ترتیب پایدار و validation. قیمت از ارزان‌ترین variant فعال مدل؛ ناموجود بودن موجودی قیمت را حذف نمی‌کند. بدون variant فعال قیمت null است، نه صفر. تخفیف درصد صحیح محصول (۰–۱۰۰)، گردکردن نیم‌به‌بالا روی مبلغ تخفیف؛ بیشترین تخفیف برحسب درصد. این قواعد نمایش در قرارداد API مستند می‌شوند.

## PRODUCTS-02 — نتیجه
API فهرست با فیلدهای تصویر عمومی/نام/عنوان/قیمت تومان/تخفیف/دسته و type تکمیل شد؛ migration افزایشی اتصال مدل و metadata تصویر/تخفیف را اضافه می‌کند. قرارداد دقیق در docs/product-list-api.md. منبع قیمت MIN variant فعال و محاسبه مشترک ListingPrice است؛ rating اضافه نشده.
تست کامل: ۲۵ موفق، ۱۴۸ assertion، ۱٫۸۵ ثانیه، exit 0. تست‌های جدید: فیلدها و نیم‌به‌بالا، تغییر قیمت سرور، جستجو نام/عنوان و wildcard literal، فیلتر ترکیبی و نتیجه خالی، چهار sort، رد rating/ورودی نامعتبر، بدون تخفیف و بدون variant فعال. تست‌های انتشار/صفحه‌بندی قبلی نیز سبزند. امنیت: فقط منتشرشده‌ها؛ ورودی query پارامتری؛ هیچ فایل خصوصی خوانده نشد. migration فقط SQLite ایزوله؛ MySQL و load/E2E اجرا نشده. فرانت و B05 شروع نشدند.
کار باز پیش از B05c همچنان آزمون چندپردازشی روی MySQL تست است؛ آزمون فعلی نسخه‌های رقیب معادل آن نیست.

## PRODUCTS-03 — فرانت فهرست — ۲۰۲۶-۱۱-۲۰
ورودی: قرارداد product-list-api.md؛ خروجی: /[locale]/products در layout عمومی موجود. پذیرش: نمایش کارت/قیمت سرور/تخفیف/دسته، اعمال جستجو و فیلتر و sort، pagination و حالت loading/empty/error/retry. شاخه frontend codex/b00a-baseline، HEAD اولیه ab87327 و clean؛ status/log/diff/cached قبل از ویرایش بررسی شد.
از WebsiteSectionLayout، Section، theme و MUI و tokens موجود و next-intl فارسی/انگلیسی استفاده شد؛ سرویس بر api-client موجود بنا شد. درخواست‌های منسوخ abort می‌شوند. دسته‌ها از تمام صفحات endpoint categories دریافت می‌شوند. نوع محصول ورودی متنی است چون endpoint فهرست typeها وجود ندارد. قیمت محاسبه نمی‌شود؛ فقط final/original سرور قالب‌بندی می‌شود.
Grid با ۱/۲/۳/۴ ستون، فرم با label/id و submit کیبورد، status زنده، alert خطا، aria-label صفحه‌بندی و تصویر alt دارد. fallback تصویر خراب/ناموجود نیز وجود دارد. تست دستی screen reader و بررسی بصری در مرورگر هنوز انجام نشده؛ ادعای تأیید کامل دسترس‌پذیری یا E2E نداریم.
node --experimental-strip-types --test src/lib/product-format.test.ts: دو تست موفق (قالب فارسی/انگلیسی/صفر و URL امن تصویر). npm.cmd run lint: exit 0. build در حال تکمیل؛ نتیجه نهایی پایین ثبت می‌شود. هیچ backend/schema/B05 تغییر نکرد.

نتیجه نهایی PRODUCTS-03: npm.cmd run lint و npm.cmd run build هر دو exit 0؛ route /[locale]/products در خروجی build حاضر است. دو تست node موفق. build اولیه در prerender مسیر موجود robots.txt timeout شد؛ timeout ۵ثانیه به‌تنهایی کافی نبود، بنابراین route به force-dynamic منتقل شد تا هنگام درخواست ساخته شود؛ هدر cache ۶۰ ثانیه و fallback حفظ شدند. دو اجرای قدیمی پس از timeout متوقف شدند؛ اجرای نهایی موفق است. ارزیابی دستی مرورگر همچنان باز است.

## DemoProductSeeder — ۲۰۲۶-۱۱-۲۰
فایل database/seeders/DemoProductSeeder.php برای اجرای دستی ساخته شد و به DatabaseSeeder اضافه نشد. guard محیط فقط local و اتصال mysql با میزبان loopback است؛ وجود هر داده در جداول کاتالوگ باعث رد اجرا می‌شود (از جمله اجرای مجدد). هیچ داده موجود حذف یا overwrite نمی‌شود. درج‌ها transaction مشترک دارند؛ همه slug/SKUها demo هستند.
۶ محصول، ۴ دسته، هر محصول یک مدل و variant: ۴ منتشرشده (یکی موجودی صفر)، یک پیش‌نویس، یکی انتشار ده سال آینده؛ تخفیف‌های ۲۰/۱۵/۱۰/۵ درصد. تصویر placeholder محلی public/demo/product-placeholder.svg؛ لینک خارجی وجود ندارد.
.env: APP_ENV=local، DB_CONNECTION=mysql، DB_HOST=127.0.0.1، DB_PORT=3306، DB_DATABASE=gerdalo؛ config cache وجود ندارد. دستور php artisan db:seed --class=DemoProductSeeder --no-interaction اجرا شد ولی در اولین بررسی جدول با SQLSTATE HY000/2002 اتصال رد شد. هیچ درج یا migration انجام نشد. سرویس MySQL راه‌اندازی یا تنظیمات اتصال دور زده نشد. موجودبودن migrationها و خالی‌بودن کاتالوگ هنوز تأیید نشده است.
تست‌های DemoProductSeederTest: ۲ موفق، ۴ assertion روی محیط testing؛ رد production پیش از دسترسی DB تأیید شد. مسیر موفق seeder روی MySQL به‌دلیل اتصال ردشده آزموده نشده؛ آماده برای تلاش پس از راه‌اندازی MySQL local است.

## PRODUCTS-PERF — ۲۰۲۶-۱۱-۲۷
ورودی: کندی /fa/products؛ پذیرش: اندازه‌گیری API/SQL، dev و build+start، تصاویر و رندر، رفع فقط علت اثبات‌شده و تست سبز.
پیش از تغییر status/log/diff/cached بررسی شد: root روی codex/docs-setup با HEAD 8f9b544 و pointer backend از قبل متفاوت (6a61ae2 → ac6dda0)، frontend روی codex/b00a-baseline با HEAD 6668c78 و clean؛ backend روی codex/b00a-baseline با HEAD ac6dda0 و clean. هر سه اکنون روی codex/products-performance هستند. تغییر قبلی pointer حفظ شد؛ commit/pointer تازه ایجاد نشد.
علت محلی اثبات‌شده: MariaDB خاموش، سپس خطای نبود جدول products و چهار migration کاتالوگ pending. فقط سرویس DB loopback و چهار migration موجود کاتالوگ اجرا شدند؛ هیچ seed/استقرار/عملیات مالی انجام نشد. کد runtime فرانت و API و ایندکس‌ها تغییر نکردند.
API قبل: timeout ده ثانیه؛ پس از روشن‌شدن و پیش از migration پنج پاسخ ۵۰۰ با میانه 226.092ms؛ بعد: پنج ۲۰۰ با میانه 194.606ms (تکرار نهایی 208.241ms). کاتالوگ محلی خالی است. SELECT فعلی یک query؛ terminate یک query telemetry اضافه دارد. آزمون ایزوله ۱/۲۴/۲۴۰ محصول و چهار sort همواره دو query کاتالوگ داشت؛ N+1 دیده نشد. ایندکس جدید توجیه نشد.
مرورگر سه نمونه در هر حالت: میانه نمایش نتیجه dev سرد/گرم 2063/1271ms، production سرد/گرم 1963.8/950.6ms. سرد به cache مرورگر اشاره دارد؛ cache پاسخ API وجود ندارد و cold DB buffer اندازه‌گیری نشده. تصویر محصول صفر؛ دو تصویر عمومی 30333 بایت انتقال سرد. نتیجه مقیاس فروشگاه واقعی ادعا نمی‌شود.
اعتبارسنجی: backend 28 tests / 200 assertions؛ frontend 23 tests؛ lint و npm.cmd run build موفق. start روی 3100 با dev موجود 3000 مقایسه شد. جزئیات، اعداد خام، محدودیت‌ها و روش تکرار در docs/performance/products-2026-11-27.fa.md و docs/products-browser-measurements.json؛ پروفایل SQL در docs/performance/products-api-profile.jsonl. ابزارهای اندازه‌گیری و تست ProductQueryCountTest اضافه شدند.
کار باز: اندازه‌گیری دیتاست واقعی پرمحصول/تصاویر واقعی و cold DB؛ محیط فعلی فاقد این داده است. اصلاح خرابی محلی تأیید شد، بهینه‌سازی حدسی انجام نشد.

## PRODUCTS-DEMO-PERF — ۲۰۲۶-۱۱-۲۷
سه زیربرش: تکمیل/اجرای دمو، اندازه‌گیری و اصلاح علت رندر، ثبت محیط پذیرش B05c. شروع: root 660a376، backend c76f8a6، frontend 6668c78؛ هر سه codex/products-performance. status/log/diff/cached بررسی شد؛ فقط pointer backend از قبل با root متفاوت بود و حفظ شد.
Seeder موجود به ۱۲ محصول/۴ دسته با تصاویر WebP محلی واقعی گسترش یافت و روی local اجرا شد: ۱۰ public، ۱ draft، ۱ future، ۱ stock=0؛ شش محصول عمومی تخفیف دارند. اجرای دوباره بدون تغییر داده رد شد. فقط local+mysql driver+loopback+کاتالوگ خالی مجاز است. دستور php artisan db:seed --class=DemoProductSeeder --no-interaction از backend؛ صفحه http://localhost:3000/fa/products. تصاویر کپی دارایی‌های خود پروژه‌اند، مجموع 1142030 بایت؛ تولید/دانلود خارجی انجام نشد.
پروفایل SSR نشان داد request اصلی یک settings دارد (metadata/layout dedup)، redirects در cache سرد یک درخواست اضافه؛ products/categories سمت client و منو/فوتر بدون endpoint مستقل. اما prefetch لینک‌های ناوبری و منوی بسته در شش navigation تولیدی ۱۰۵ GET اضافی/اصلی سرور ایجاد می‌کرد (۹۹ settings+۶ SEO). فقط prefetch ناوبری عمومی در PublicHeader/HeaderMegaMenuPanel/PublicFooter غیرفعال شد؛ درخواست‌های speculative در شش نمونه بعد صفر و SSR مجموعاً ۷ درخواست (۶ settings+۱ redirects) شد.
میانه نمایش ۱۰ کارت production سرد/گرم از 4571.8/2427.5ms به 1504.7/859.6ms رسید؛ تکرار نهایی 1626.6/814.1ms. API مستقیم میانه 192.632ms، دو SELECT کاتالوگ و یک telemetry در terminate؛ ایندکس/رندر SSR/تصاویر/قیمت تغییر نکردند.
دیتابیس محلی با SELECT VERSION برابر 12.3.3-MariaDB-log و isolation=REPEATABLE-READ؛ compose production پروژه mysql:8.0 است، سرور واقعی بررسی نشده. پذیرش رقابت B05c باید روی MySQL 8.0/InnoDB تست مستقل هم‌نسخه/هم‌تنظیم هدف و چند پردازش واقعی باشد؛ MariaDB/SQLite مدرک جایگزین نیستند. آزمون B05c در این نوبت اجرا نشده است.
اعتبارسنجی: ۳۰ تست backend/۲۰۴ assertion، ۲۳ تست frontend، lint و build نهایی موفق؛ مرورگر ۱۰ کارت/تصاویر سالم/صفر prefetch و کلیک واقعی لینک بلاگ با redirect موجود به خانه را تأیید کرد. فرض نادرست اولیه آزمون بلاگ و اصلاح ابزار تشخیص redirect در گزارش مستند شد؛ آزمون نهایی موفق است.
گزارش کامل و اعداد/traceهای قبل و بعد: docs/performance/products-seeded-2026-11-27.fa.md. هیچ commit خودکار، عملیات مالی یا استقرار واقعی انجام نشد. داده دمو و سرویس‌های قبلی محلی حفظ می‌شوند؛ start و Chrome آزمایشی در پایان متوقف شدند.

## PRODUCTS-UI-1 — ۲۰۲۶-۱۱-۲۷ — سبز
شاخه root/frontend: codex/products-redesign. شروع root 660a376 و frontend 6668c78؛ status/log/diff/cached بررسی شد. تغییرات قبلی backend، ابزارهای performance، progress قبلی و سه فایل header/layout از کار قبلی حفظ و از commit این زیربرش جدا شدند.
سه مرجع پیوست دیده شدند؛ docs/design در workspace موجود نبود. دسکتاپ: breadcrumb/hero گرادیان با متن fa/en، فیلتر دسته و نوع در ستون ابتدای جریان RTL/LTR، کارت sticky، شمارش و چهار sort، شبکه ۲/۳/۴ ستون مطابق lg=1200 و xl=1920، کارت تصویر/قیمت سرور/تخفیف با theme و tokens. جستجو و حالت loading/empty/error/retry حفظ شد. مسیر جزئیات محصول موجود نیست؛ لینک و افزودن سبد ساختگی اضافه نشد. price/availability به علت نبود قرارداد اضافه نشدند. نوع همچنان متن آزاد است چون endpoint فهرست نوع وجود ندارد.
header/layout مشترک تغییر نکرد؛ اختلاف ظاهر/لوگو با تصویر مرجع باقی است. فقط گرادیان، بدون کپی تصویر تزئینی. API/backend بدون تغییر این کار.
اعتبارسنجی: lint و build موفق؛ ۲۳ تست frontend موفق؛ tests/products-components.mjs روی Chrome CDP با API واقعی: fa/en، ۴ ستون در xl، فیلتر category/type، تخفیف و empty/recovery و محل sidebar موفق. فرض اولیه تست ۴ ستون در 1600 اصلاح شد چون xl موجود 1920 است؛ قانون theme عوض نشد. Playwright نصب نیست و نصب نشد. آزمون مودال و active count به زیربرش دوم تعلق دارد.

## PRODUCTS-UI-2 ? ????-??-?? ? ???
??? ???? codex/products-redesign ? ?? ?? ??? ? commit ??????? ???????? ?????? ? ???? ?? commit 5b3e86d ??? ????. ??? lg ???? ?????? ? dropdown ????????? ? ???? ???????? ??????????? ?? ????? ???????? ?????????? ??? ? ???? ????? ???? ??????. ????? ???????? ????????? ??? ??????? ???? ???.
??? ??? ??????? ??? ?????? ???? ? ?? accordion? ???????? ??? ? ????? ????? ??? ??????. ??? ??? ??? ?????? ????. ????? ????????? ?? API ???? ?? ????? ????? ? ??? ??????? ????? ?????? ??????. ????????? ?? ?? ????? ???? state ????? ???? ???????. ?????? ?? fa/en ??? ????.
??? Chrome CDP ??? build ?????? ? API ???? ?? ???? ???? ?????? ????? ? ???????? ?????? RTL ?? ??? ? ???? LTR ?? ??? ????? ?? ???? ???. ??? ???? ???? ????? ????? ? ???? ????? ??? ? ???? ??? ???? accordion? ?????? ?????????? Tab ???? ?????? Escape? ???? ????????? ?????? ????? ? ???? ??? ?????? ???. lint? build ? ?? ??? ???? ????? ??? ???? ?????. Playwright ?? ????? ???? ? ?????????? ???? ???? ???.
????? ????? ?????? ?: commit ?????? 8b432eb ?? ????? ?????? prefetch ?? ??? ???? ?? ??? ????? ??? ??? ???? ???. ???????? ?????? ???? ?? ?? ??????? ?? ?? backend ????? ????. commit ?????? ? ??? ???????? ????? ???? ????? ? ??? ?? ?? ?? ???????.

## اصلاح ابعاد کارت محصولات — ۲۰۲۶-۱۱-۲۸
فقط فرانت روی codex/products-redesign. قاب عکس کوتاه‌تر و دارای سقف ارتفاع شد. لایهٔ داخلی با فاصله از لبه، اندازهٔ عکس را محدود می‌کند و object-fit: contain نسبت عکس را حفظ می‌کند. فاصله‌های متن و اسکلت بارگذاری نیز جمع‌وجور شدند. اندازه‌گیری Chrome روی ۱۰ کارت در عرض‌های ۳۷۵، ۹۰۰، ۱۳۶۵ و ۱۹۲۰ پیکسل، بدون بیرون‌زدگی عکس تأیید شد. build، lint، ۲۳ تست فرانت و آزمون مرورگر دسکتاپ و موبایل در fa/en موفق بودند.

## حذف جست‌وجوی داخل صفحه محصولات — ۲۰۲۶-۱۱-۲۸
ورودی و دکمهٔ جست‌وجوی داخل صفحه، state مربوط به آن و ترجمه‌های بلااستفادهٔ فارسی و انگلیسی حذف شدند. فیلتر دسته و نوع و مرتب‌سازی در دسکتاپ و موبایل همچنان از state مشترک صفحه استفاده می‌کنند. lint و ۲۳ تست فرانت موفق بودند.

## صفحه محصول — زیربرش ۱ — ۲۰۲۶-۱۱-۲۸
API عمومی slug و ProductOffer مشترک برای انتشار و خریدپذیری؛ ListingPrice مشترک برای قیمت لیست و variant. گالری مرتب و مرتبط دستی یا آخرین محصولات همان دسته. وضعیت‌های draft/hidden/null/future و تخفیف نامعتبر ۴۰۴ می‌دهند.
تست: php artisan test روی SQLite حافظه‌ای: ۳۳ تست و ۲۴۰ assertion موفق؛ ۵ query ثابت جزئیات و ۲ query ثابت لیست. خطای انتقال whereBetween اصلاح و کل suite سبز شد. commit بک‌اند 46d7b4d و گزارش 986dbf8 پیش از شروع فرانت.

## صفحه محصول — زیربرش ۲ — ۲۰۲۶-۱۱-۲۸
تکمیل مسیر /[locale]/products/[slug] با دریافت سمت سرور و metadata پایه، گالری کلید/لمس، جدول چندانتخابی با label و خطای مرتبط و کنترل موجودی، توضیحات، دسته، قیمت و تخفیف. ProductCard مشترک اکنون به slug لینک دارد؛ مرتبط‌ها همان کامپوننت را استفاده می‌کنند. ترجمه‌های جدید fa/en در next-intl؛ صفحه پیدا نشد، loading و خطا با تلاش مجدد. سبد غیرفعال با پیام به‌زودی؛ بدون localStorage یا سبد ساختگی.
Seeder نمایشی برای هر محصول ۴ ترکیب رنگ/سایز/مدل، شامل ترکیب ناموجود و غیرفعال، و یک محصول کاملاً ناموجود گسترش یافت؛ توضیحات و تصویر جانبی دارد. محافظ local/loopback/کاتالوگ خالی حفظ شد؛ seeder روی کاتالوگ موجود اجرا نشد.
اعتبارسنجی نهایی: backend تمام ۳۳ تست و ۲۴۰ assertion؛ frontend تمام ۲۵ تست Node؛ npm.cmd run lint و npm.cmd run build موفق. build اولیه به دریافت فونت Google نیاز داشت و با دسترسی شبکه موفق شد. مشکل encoding متن‌های جدید فارسی اصلاح و آزمون فارسی دوباره اجرا شد.
مرورگر واقعی Chrome علیه build و API محلی: tests/product-detail-components.mjs در en/1440 و fa/375، metadata، جدول، ۴+۲ انتخاب مستقل، خطای بیش‌ازموجودی و aria-describedby، دو variant غیرفعال، گالری Home/End و swipe، مرتبط و ۴۰۴ و نبود overflow موفق. tests/products-components.mjs قبلی نیز desktop و responsive در fa/en سبز. تست اولیه قبل از hydration اجرا می‌شد؛ انتظار hydration اضافه شد.
آزمون قطع واقعی API و بازیابی: tests/product-detail-retry.mjs سبز. router.refresh همراه reset بازیابی را کامل نمی‌کرد؛ دکمه اکنون درخواست کامل تازه با reload می‌فرستد و بعد از وصل مجدد API موفق شد. PRODUCT_API_URL اختیاری فقط برای آدرس داخلی سمت سرور است؛ پیش‌فرض همان API عمومی فعلی.
برای تکرار تست مرورگر: tools/product-detail-fixture.php روی MySQL محلی داده موقت می‌سازد، build/start فرانت روی 3100 و Chrome با CDP 9223 لازم است؛ پس از تست fixture.php cleanup. برای تست retry، فرانت را با PRODUCT_API_URL=http://localhost:8111/api اجرا کنید؛ ابتدا API آن پورت خاموش و پس از پیام PASS failure با artisan serve --port=8111 روشن شود. هیچ پاسخ API mock نشده است.
داده‌های fixture پس از تست حذف شدند. migration محلی پس از تأیید env=local و MySQL روی 127.0.0.1 اجرا شد؛ علاوه بر migration جدید، دو migration معوق contact email nullable و permission tables نیز اجرا شدند. هیچ سرور واقعی یا عملیات مالی استفاده نشد. موارد خارج دامنه (نظرات، امتیاز، طراح، همراه‌خرید، Preview/Mockup و سبد واقعی) ساخته نشدند.

## B02a — ترجمه محتوای داینامیک — ۲۰۲۶-۱۱-۲۸
زبان‌های فعال fa/en، جهت، ترتیب و اشاره‌گر واحد زبان پیش‌فرض اضافه شد. غیرفعال‌کردن و حذف زبان پیش‌فرض در مدل و دیتابیس رد می‌شود و تغییر اتمیک پیش‌فرض برای زیربرش مدیریت زبان ممکن است. API عمومی زبان غیرفعال/ناشناخته/locale آرایه‌ای یا خالی را ۴۰۴ می‌کند؛ نبود locale از پیش‌فرض DB استفاده می‌کند. GET /api/v1/languages فقط زبان‌های فعال را مرتب برمی‌گرداند.

content_translations برای محصول، دسته، variant و تصویر با FK، cascade و قاعده دقیق یک مالک ساخته شد. slug در نوع موجودیت و زبان یکتا است. migration به‌صورت expand/backfill تمام name/title/description/slug و color/size/model/alt موجود را به fa منتقل کرد و ستون‌های قدیمی را نگه داشت. تست migration مقادیر و تعداد رکوردهای چهار جدول را قبل و بعد مقایسه کرد.

لیست، جزئیات، جست‌وجو، دسته‌ها، variantها، تصاویر و مرتبط‌ها locale را می‌پذیرند، fallback فیلدی دارند و locale/fallback_locale/translation_fallback را اعلام می‌کنند. slug ابتدا در زبان درخواستی و سپس پیش‌فرض جست‌وجو می‌شود. فرانت locale مسیر را به همه درخواست‌های کاتالوگ می‌دهد و تعویض زبان صفحه جزئیات را به slug پیش‌فرض قابل حل می‌برد؛ RTL/LTR موجود حفظ شد.

Seeder دمو ۱۲ محصول و ۴۸ variant دو زبانه می‌سازد؛ demo-product-3 عمداً ترجمه انگلیسی ندارد و کاملاً ناموجود است. اسکریپت MySQL روی دیتابیس تصادفی جدا، migrate کامل، seeder، fallback، محصول ناموجود و حفاظت پیش‌فرض را تأیید و همان دیتابیس را حذف کرد. migration روی MySQL محلی نیز با backfill اجرا شد؛ سرور واقعی یا عملیات مالی انجام نشد.

اعتبارسنجی نهایی: backend ۴۰ تست و ۳۳۴ assertion؛ frontend ۲۷ تست Node؛ lint و build موفق. query count با ۱ و ۳۰ ترجمه ثابت ماند: لیست/دسته ۳ و جزئیات ۶ query (یک lookup ثابت زبان). Chrome روی en/1440 و fa/375 محتوای متفاوت، slug محلی، metadata، alt، variant و مرتبط را تأیید کرد؛ آزمون‌های قبلی لیست دسکتاپ و responsive در هر دو زبان هم سبز ماندند. fixture و پروفایل Chrome پس از تست حذف شدند.

commitها: backend `744ac7c` و frontend `02a8ec1` روی شاخه `codex/product-detail`.

## پنل ادمین کاتالوگ — زیربرش ۱ — ۲۰۲۶-۱۱-۲۸
API و صفحات مدیریت دسته‌بندی و زبان با استفاده از layout، جدول، فرم و RBAC موجود تکمیل شدند. دسته‌بندی چهار فیلد ترجمه‌پذیر، وضعیت و ترتیب دارد؛ توضیحات چاپ فقط ذخیره می‌شود. زبان شامل کد قابل تغییر، نام، جهت، وضعیت، ترتیب و پیش‌فرض است و guard مدل/DB برای پیش‌فرض حفظ شد. تغییر کد، FK ترجمه و تنظیم پیش‌فرض را تراکنشی منتقل می‌کند.

مجوزهای مستقل catalog.categories.* و catalog.languages.* روی تمام endpointها اعمال شدند. تست‌های موفق، validation شامل script/slug/ترجمه ناقص، ۴۰۱/۴۰۳ و داده fa/en را پوشش می‌دهند. backend: ۴۳ تست/۳۸۲ assertion؛ frontend: ۳۰ تست؛ lint و build سبز. زیربرش ۲ قبل از این دروازه شروع نشد.

commitها: backend `ad8d107` و frontend `7e8c51f` روی شاخه `codex/product-detail`.

## پنل ادمین کاتالوگ — زیربرش ۲ — ۲۰۲۶-۱۱-۲۸
API و صفحه محصولات با جستجو، فیلتر دسته/وضعیت، pagination و فرم ترجمه‌پذیر عنوان، slug و rich text ساخته شد. قیمت پایه و تخفیف عدد صحیح تومان، وضعیت‌های draft/published/inactive و تاریخ انتشار ذخیره می‌شوند؛ HTML خطرناک رد و تگ‌های خارج allowlist پاک می‌شوند. version و compare-and-swap از overwrite ویرایش هم‌زمان محصول جلوگیری می‌کند.

variantهای رنگ/سایز/مدل دو‌زبانه، SKU یکتا، قیمت، وضعیت و موجودی در همان فرم محصول مدیریت می‌شوند. اصلاح موجودی endpoint و فرم جدا با علت اجباری دارد و تاریخچه‌ی actor/before/after/delta/reason نمایش داده می‌شود؛ ویرایش عمومی variant اجازه تغییر stock ندارد. مجوزهای مستقل products، variants و inventory در backend اعمال شدند. backend: ۴۶ تست/۴۲۷ assertion؛ frontend: ۳۲ تست؛ lint و build سبز. seeder نمایشی تغییر نکرد.

commitها: backend `5438f99` و frontend `9ce3a48` روی شاخه `codex/product-detail`.

## پنل ادمین کاتالوگ — زیربرش ۳ — ۲۰۲۶-۱۱-۲۸
بارگذاری، جایگزینی، حذف، ترتیب و انتخاب تصویر اصلی با alt مستقل fa/en به فرم محصول افزوده شد. backend نوع واقعی فایل و تطابق پسوند را می‌سنجد، فقط JPG/PNG/WEBP را می‌پذیرد، نام UUID می‌سازد و سقف configurable حجم/ابعاد را اعمال می‌کند. thumbnail فهرست با Intervention موجود به WEBP حداکثر ۶۴۰px تولید می‌شود؛ مسیر داخلی فایل و نام اصلی در پاسخ عمومی/ادمین افشا نمی‌شود.

حذف تصویر اصلی main_image_url را null می‌کند تا placeholder موجود کار کند؛ جایگزینی پس از commit فایل قبلی را پاک می‌کند و API عمومی تصویر اصلی را دوبار برنمی‌گرداند. سقف پیشنهادی ۵MB و ۶۰۰۰×۶۰۰۰ در decisions.md با وضعیت «پیشنهادی، مصوب نیست» ثبت شد. backend: ۴۹ تست/۴۷۱ assertion؛ frontend: ۳۳ تست؛ lint و build سبز. seeder نمایشی تغییر نکرد.

commitها: backend `928c4c2` و frontend `761d3e0` روی شاخه `codex/product-detail`.

## دسترسی امن ادمین در local — ۲۰۲۶-۱۱-۲۸
دستور `php artisan local:admin` اضافه شد: فقط با `APP_ENV=local` اجرا می‌شود، در محیط‌های دیگر failure می‌دهد، اگر ادمینی موجود باشد چیزی را تغییر نمی‌دهد و در نبود ادمین رمز تصادفی را فقط یک‌بار نمایش می‌دهد. `--check` وضعیت ادمین‌ها را بدون نمایش credential گزارش می‌کند.

DefaultWebsiteAdminSeeder نیز خارج local هیچ کاربری نمی‌سازد و fallback رمز hard-coded حذف شد؛ در local فقط با `LOCAL_ADMIN_PASSWORD` حداقل ۱۲ کاراکتری عمل می‌کند. drift قدیمی enum دیتابیس local از `Website Editor` به `Admin` با migration داده‌نگهدار اصلاح شد. آزمون backend: ۵۱ تست و ۴۷۹ assertion؛ تست‌ها عدم ساخت در production و ساخت super-admin تأییدشده در local را پوشش می‌دهند.

## ۲۰۲۶-۱۲-۰۲ | انتشار زبانی، زیربرش ۱

- ممیزی، مصوبات و قواعد پیشنهادی ثبت شدند. صفحهٔ ورود مشترک است و مسیرهای آن حفظ شدند.
- محصولی که ترجمهٔ انگلیسی ندارد دیگر در `/en` دیده نمی‌شود. آدرس مستقیم آن در انگلیسی ۴۰۴ می‌دهد. متن زبان دیگر و فیلدهای خالی توضیحات و alt از پاسخ عمومی کنار گذاشته شدند.
- migration افزایشی است. آزمون SQLite شمار ترجمه‌های موجود را پیش و پس از migration مقایسه کرد (۸ ← ۸) و برابری مقادیر قبلی را بررسی کرد. اجرای migration و دادهٔ نمایشی روی MySQL محلی موقت نیز موفق بود (۱۲ محصول و ۴۸ variant).
- ۵۴ تست بک‌اند با ۹۹۷ assertion سبز شد. تعداد پرس‌وجو در فهرست و جزئیات با افزایش داده ثابت ماند.
- `npm.cmd run lint` و ۲ تست مسیر انتخاب زبان سبز شدند. کامیت بک‌اند `ca6e9f7` و کامیت فرانت‌اند `007fca1` است.

## ۲۰۲۶-۱۲-۰۲ | انتشار زبانی، زیربرش ۲

- API مدیریت ترجمه‌های کلیدخورده با زبان را مستقل از هدر درخواست ذخیره می‌کند. پیش‌نویس ناقص پذیرفته می‌شود و انتشار، خطای ۴۲۲ با مسیر دقیق نام، slug یا برچسب variant ناقص می‌دهد.
- هر تغییر انتشار با مجوز `catalog.products.publish` یا `catalog.categories.publish` انجام می‌شود. Seeder مجوزهای پروژه این مجوزها را ثبت می‌کند. تغییر وضعیت و زمان انتشار در همان تراکنش با کاربر، زبان و مقدار قبل و بعد در Audit Log ثبت می‌شود.
- API تک‌ردیفی و گروهی نسخهٔ هر ردیف را بررسی می‌کنند. عملیات گروهی نتیجهٔ هر ردیف را جداگانه گزارش می‌دهد. گزارش کامل‌بودن و فیلتر زبان در فهرست مدیریت در دسترس‌اند.
- ۵۷ تست بک‌اند با ۱۰۵۸ assertion سبز شد. migration و دادهٔ نمایشی در MySQL موقت محلی نیز سبز بود. کامیت بک‌اند `aa4e2cd` است.

## ۲۰۲۶-۱۲-۰۲ | انتشار زبانی، زیربرش ۳ الف

- پوستهٔ پنل زبان فارسی و جهت راست‌به‌چپ را صریح اعمال می‌کند. مسیر انگلیسی پنل با ۳۰۸ به مسیر بدون پیشوند می‌رود. پاسخ ورود انگلیسی مشترک ۲۰۰ بود.
- انتخاب‌گر سایت زبان‌های فعال با مسیر عمومی پشتیبانی‌شده را از API می‌گیرد. وقتی محصول در زبان مقصد منتشر نشده، مقصد فهرست محصولات همان زبان است.
- بررسی HTTP روی اجرای محلی Next.js، ۴ آزمون مسیر، `npm.cmd run lint` و `npm.cmd run build` موفق بودند. کامیت فرانت‌اند `88787b9` است.

## ۲۰۲۶-۱۲-۰۲ | انتشار زبانی، زیربرش ۳ ب

- فرم‌های محصول و دسته‌بندی تب‌های زبان فعال، ذخیرهٔ یک‌درخواستی، پیشنهاد نامک، کپی متن فارسی، هشدار خروج و خطاهای وابسته به زبان دارند. کارت انتشار وضعیت و موعد هر زبان را جدا از وضعیت کلی نمایش می‌دهد.
- فهرست‌ها وضعیت هر زبان و فیلتر ترجمه را نشان می‌دهند. عملیات گروهی با تأیید کاربر انجام می‌شود و موفقیت یا علت خطای هر ردیف را گزارش می‌کند. نام نمایشی پنل به‌ترتیب از فارسی، انگلیسی و سایر ترجمه‌های موجود انتخاب می‌شود.
- اجرای مرورگر با نشست واقعیِ آزمایشی و پایگاه SQLite موقت، مسیر فارسی پنل، ورود انگلیسی مشترک، تعویض تب با صفحه‌کلید، نگه‌داشتن متن، خطای زبان، هشدار دسته، انتشار تک‌زبانه، موفقیت جزئی گروهی، بازگشت انتخاب‌گر به فهرست مقصد و حذف زبان غیرفعال را تأیید کرد. سناریو در `gerdalo-frontend/tests/catalog-publication-browser.mjs` ثبت شده است.
- دادهٔ نمایشی ۱۲ محصول و ۴۸ variant دارد. حالت‌های فقط فارسی، فقط انگلیسی و ترجمهٔ انگلیسی پیش‌نویس با MySQL موقت محلی بررسی شدند. فهرست نمونه ۹ محصول در فارسی و ۸ محصول در انگلیسی دارد.
- ۵۸ تست بک‌اند با ۱۰۶۲ assertion، ۳۷ تست فرانت، `npm.cmd run lint` و `npm.cmd run build` سبز شدند. کامیت بک‌اند `f501f38` و کامیت فرانت‌اند `3bbe0aa` است.

## ۲۰۲۶-۱۲-۰۲ | رفع خطای ایجاد محصول در محیط محلی

- دو migration انتشار ترجمه و نسخهٔ دسته‌بندی در پایگاه MySQL محلی معوق بودند و API کاتالوگ با خطای ۵۰۰ پاسخ می‌داد. هر دو اجرا شدند. تعداد ۱۳ محصول، ۴ دسته، ۱۳ variant و ۳۴ ترجمه پس از اجرا ثابت ماند.
- دو مجوز انتشار فقط برای نقش موجود Super Admin ثبت شدند. فهرست عمومی محصولات در فارسی و انگلیسی و فهرست دسته‌های فارسی پاسخ ۲۰۰ دادند. درخواست آزمایشی ایجاد و انتشار محصول فارسی پاسخ ۲۰۱ داد و تراکنش آزمایشی بازگردانده شد.

## ۲۰۲۶-۱۲-۰۲ | نمایش تصویر و قیمت محصول تازه

- پیوند عمومی فایل‌ها در محیط محلی برقرار شد. فایل تصویر محصول ۲۳ پاسخ ۲۰۰ داد. کارت محصول در نبود عکس اصلی از اولین تصویر مرتب‌شدهٔ گالری استفاده می‌کند و پنل برای اولین بارگذاری، گزینهٔ عکس اصلی را پیش‌فرض فعال می‌کند.
- محصول ۲۳ قیمت پایهٔ ثبت‌شده و صفر تنوع فعال دارد. قاعدهٔ قیمت عمومی از ارزان‌ترین تنوع فعال حفظ شد. فرم این تفاوت را توضیح می‌دهد و قیمت پایه را در فرم تنوع جدید پیشنهاد می‌کند.
- ۵۸ تست بک‌اند با ۱۰۶۷ assertion، بررسی نوع فرانت‌اند و دریافت زندهٔ عکس و متادیتای محصول از API محلی موفق بودند. کامیت بک‌اند `1fa5495` و کامیت فرانت‌اند `f9d2fc2` است.

## ۲۰۲۶-۱۲-۰۲ | نمایش متن قالب‌دار توضیحات محصول

- صفحهٔ محصول توضیح را به‌صورت پاراگراف و متن قالب‌دار نمایش می‌دهد. API جزئیات قالب‌های مجاز را حتی برای توضیحات قبلی پالایش می‌کند.
- ۵۹ تست بک‌اند با ۱۰۶۹ assertion و بررسی نوع فرانت‌اند موفق بودند. صفحهٔ واقعی محصول در محیط محلی بررسی شد و توضیح ذخیره‌شده را به‌صورت پاراگراف نشان داد. کامیت بک‌اند `fc1443b` و کامیت فرانت‌اند `046288e` است.
