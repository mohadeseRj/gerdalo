# قرارداد API پنل طراح

تمام مسیرهای جدول زیر پیشوند `/api/{lang}/v1/designer/` دارند. ترتیب middleware مطابق `php artisan route:list --json` است.

- **L** شامل `set-locale → api` است. middleware ثبت درخواست‌های غیر GET عضو گروه `api` است.
- **D** شامل `L → auth:api → Modules\Users\Http\Middleware\EnsureDesignerAccess` است. مسیرهای D برای مهمان ۴۰۱ و برای کاربر فاقد شرایط پنل ۴۰۳ می‌دهند. شماری از عملیات نوشتن، دسترسی حساب را داخل تراکنش هم دوباره بررسی می‌کنند.
- «—» در ستون نام یعنی route بی‌نام است. ستون خطا، وضعیت‌های کاربردی اضافه بر گیت و خطاهای زیرساختی را فهرست می‌کند.

| متد | مسیر نسبی | middleware | نام | نمونهٔ ساختار موفق | خطاهای کاربردی |
|---|---|---|---|---|---|
| POST | `auth/login` | L → `throttle:12,1,designer-login` | — | ورود با کد پیامکی از مسیر مشترک `auth/otp/verify` | 403، 422، 429 |
| POST | `auth/register` | L → `throttle:5,1,designer-register` | — | `201 Registration` | 422، 429 |
| GET / HEAD | `collections` | D | — | `200 Page<Taxonomy>` | 422 |
| POST | `collections` | D → `throttle:30,1,studio-taxonomy` | — | `201 {data: TaxonomyDetail}` | 422، 429 |
| GET / HEAD | `collections/products` | D | — | `200 Page<{id, name, designer_id, status, review_status}>` | 422 |
| GET / HEAD | `collections/{id}` | D | — | `200 {data: TaxonomyDetail}` | 404 |
| PUT | `collections/{id}` | D → `throttle:30,1,studio-taxonomy` | — | `200 {data: TaxonomyDetail}` | 404، 409، 422، 429 |
| DELETE | `collections/{id}` | D → `throttle:30,1,studio-taxonomy` | — | `204 بدون بدنه` | 404، 409، 422، 429 |
| GET / HEAD | `dashboard` | D | — | `200 {data: {total, published, draft, pending_review, approved, rejected}}` | — |
| GET / HEAD | `designs` | D | — | `200 Page<Design>` | 422 |
| POST | `designs` | D → `throttle:10,1,designer-upload` | — | `201 {data: Version}` | 403، 422، 429 |
| GET / HEAD | `designs/{design}` | D | — | `200 {data: Design}` | 404 |
| POST | `designs/{design}/versions` | D → `throttle:10,1,designer-upload` | — | `201 {data: Version}` | 403، 404، 422، 429 |
| GET / HEAD | `designs/{design}/versions/{version}/download` | D | — | `200 جریان باینری attachment` | 404 |
| GET / HEAD | `designs/{design}/versions/{version}/preview` | D | — | `200 جریان image/webp` | 404 |
| GET / HEAD | `product-models` | D | — | `200 {data: [{id, name, variants: [{id, name, base_price_toman}]}]}` | 422 |
| GET / HEAD | `product-types` | D | — | `200 {data: [TypeSettings]}` | — |
| GET / HEAD | `products` | D | — | `200 Page<Product>` | 422 |
| POST | `products` | D | — | `201 {data: ProductDetail}` | 422 |
| GET / HEAD | `products/{product}` | D | — | `200 {data: ProductDetail}` | 404 |
| PUT | `products/{product}` | D | — | `200 {data: ProductDetail}` | 404، 409، 422 |
| DELETE | `products/{product}` | D | — | `204 بدون بدنه` | 404، 409، 422 |
| POST | `products/{product}/submit` | D | — | `200 {data: ProductDetail}` | 404، 409، 422 |
| PUT | `products/{product}/taxonomies` | D → `throttle:30,1,studio-taxonomy` | — | `200 {data: ProductDetail}` | 404، 409، 422، 429 |
| GET / HEAD | `profile` | D | — | `200 Profile` | — |
| PUT | `profile` | D | — | `200 Profile` | 409، 422 |
| GET / HEAD | `tags` | D | — | `200 Page<Taxonomy>` | 422 |
| POST | `tags` | D → `throttle:30,1,studio-taxonomy` | — | `201 {data: TaxonomyDetail}` | 422، 429 |
| GET / HEAD | `tags/products` | D | — | `200 Page<{id, name, designer_id, status, review_status}>` | 422 |
| GET / HEAD | `tags/{id}` | D | — | `200 {data: TaxonomyDetail}` | 404 |
| PUT | `tags/{id}` | D → `throttle:30,1,studio-taxonomy` | — | `200 {data: TaxonomyDetail}` | 404، 409، 422، 429 |
| DELETE | `tags/{id}` | D → `throttle:30,1,studio-taxonomy` | — | `204 بدون بدنه` | 404، 409، 422، 429 |
| GET / HEAD | `terms` | D | — | `200 Terms` | — |
| POST | `terms` | D → `permission:designer.terms.accept` | designer.terms.accept | `200 Terms` | 403 permission، 422 |
| PUT | `custom-work` | D → `throttle:120,1,studio-jobs` | — | `200` پذیرش کار سفارشی `{accepts}` | 422 |
| GET / HEAD | `jobs` | D → `throttle:120,1,studio-jobs` | — | `200` کارهای همین طراح | — |
| GET / HEAD | `jobs/{job}` | D → `throttle:120,1,studio-jobs` | — | `200 {data: Job}` بدون اطلاعات تماس مشتری | 404 |
| POST | `jobs/{job}/accept` | D → `throttle:120,1,studio-jobs` | — | `200` پذیرش کار | 404، 409 |
| POST | `jobs/{job}/reject` | D → `throttle:120,1,studio-jobs` | — | `200` رد کار | 404، 409، 422 |
| POST | `jobs/{job}/versions` | D → `throttle:120,1,studio-jobs` | — | `200` ارسال نسخه (multipart) | 404، 409، 422 |
| POST | `jobs/{job}/questions` | D → `throttle:120,1,studio-jobs` | — | `200` ثبت سؤال | 404، 409، 422 |
| GET / HEAD | `jobs/{job}/references/{reference}` | D → `throttle:120,1,studio-jobs` | — | فایل تصویر مرجع | 404 |
| GET / HEAD | `jobs/{job}/versions/{version}/{name}` | D → `throttle:120,1,studio-jobs` | — | فایل نسخه | 404 |

### درآمد و تسویه

middleware این مسیرها `E` است: `set-locale`، `api`، `auth:api` و `EnsureEarningsAccess` (طراح تأییدشده یا متوقف‌شده).

| متد | مسیر | middleware | پاسخ موفق | خطاها |
| --- | --- | --- | --- | --- |
| GET / HEAD | `earnings` | E | `200` مانده‌ها، بدهی، حساب، درخواست‌ها، اصلاح‌ها و ردیف‌ها | 403 |
| POST | `earnings/payouts` | E → `throttle:20,1,payout` | `201 {id}`، بدنه `{amount}` | 403، 409، 422، 429 |
| DELETE | `earnings/payouts/{id}` | E | `200` | 403، 404، 409 |
| POST | `earnings/bank/code` | E → `throttle:10,1,bank-code` | `200 {length, resend, local}` | 403، 409، 429 |
| POST | `earnings/bank` | E → `throttle:10,1,bank-change` | `201`، بدنه `{iban, card, holder, code}` | 403، 409، 422، 429 |
| GET / HEAD | `stop-request` | E | `200 {requested_at}` | 403 |
| POST | `stop-request` | E → `throttle:5,1,stop-request` | `200 {requested_at}` | 403، 409، 422، 429 |

## شکل داده‌ها

- `Page<T>` شامل `current_page, data: [T], first_page_url, from, last_page, last_page_url, links, next_page_url, path, per_page, prev_page_url, to, total` است. لینک‌ها `url, label, active` و برای پیوندهای صفحه، قبلی و بعدی فیلد `page` دارند. اندازهٔ صفحه برای محصول و فایل ۲۰ و برای رده‌بندی و گزینه‌های عضویت ۲۵ است.
- مسیرهای قدیمی احراز هویت طراح به همان کنترلر مشترک مسیرهای `/api/{lang}/v1/auth` وصل‌اند. `Login` با کد `LOGIN_SUCCESS` توکن و `user.can_sell` را برمی‌گرداند. `Registration` با کد `ACCOUNT_CREATED` حساب سطح اول می‌سازد. هر دو شکل `{success, code, message, data}` دارند.

### درخواست دسترسی فروش

- `GET /api/{lang}/v1/account/seller-application` برای کاربر بازار فعال، `{data: {level, status, reason, application}}` را برمی‌گرداند. `application` آخرین پاسخ‌ها، زمان و شناسهٔ درخواست را دارد. قبل از درخواست اول، `status` و `application` تهی هستند.
- `POST` در همان مسیر `experience` و `plans` را می‌گیرد. `portfolio` یک URL اختیاری HTTP/HTTPS است. ثبت موفق پاسخ ۲۰۱ و درخواست در حال بررسی پاسخ ۴۰۹ دارد. بعد از رد می‌توان درخواست اصلاح‌شده فرستاد.
- جزئیات ادمین شامل آخرین درخواست است. `approve` و `reject` برای فرم‌های جدید به `application_id` نیاز دارند. تصمیم دربارهٔ درخواست قدیمی پاسخ ۴۰۹ دارد و برای رد `reason` الزامی است. `disable` و `enable` دسترسی فروش را تغییر می‌دهند.

### آدرس‌های حساب بازار

- `GET /api/{lang}/v1/account/address-locations` فهرست استان‌ها و شهرها، نام فارسی و انگلیسی، و مختصات مرکز شهر را از دادهٔ محلی پروژه می‌دهد.
- `GET /api/{lang}/v1/account/addresses` آدرس‌های صاحب حساب و کلیدهای اطلاعات هویتی ناقص را برمی‌گرداند. `POST` در همان مسیر آدرس ثبت‌شده و وضعیت جدید اطلاعات هویتی را با پاسخ ۲۰۱ می‌دهد.
- ورودی شامل استان، شهر متعلق به آن استان، مختصات انتخابی، آدرس پستی، پلاک، واحد اختیاری و کد پستی است. اطلاعات گیرندهٔ دیگر با `recipient_is_other` الزامی می‌شوند. اعتبارسنجی اطلاعات هویتی فقط روی فیلدهای خالی حساب انجام می‌شود و تکمیل آن‌ها در همان تراکنش ثبت آدرس انجام می‌گیرد.

### فهرست سفارش‌های حساب بازار

- `GET /api/{lang}/v1/account/orders` خلاصهٔ سفارش‌های صاحب حساب را با شناسه، وضعیت، تاریخ ثبت و مبلغ تومان برمی‌گرداند. پاسخ از جدید به قدیم و با ۱۲ سفارش در هر صفحه مرتب می‌شود.
- `tab=all` همهٔ وضعیت‌ها را می‌دهد. `current` وضعیت‌های در انتظار پرداخت، پرداخت‌شده، پردازش و آماده‌سازی را دارد. `shipped` شامل ارسال‌شده و تحویل‌شده است. `cancelled` سفارش‌های لغوشده را می‌دهد. بازگشت وجه در «همه» دیده می‌شود.

### علاقه‌مندی‌های حساب بازار

- `GET /api/{lang}/v1/account/wishlist?locale=fa` کارت محصولات ذخیره‌شده و منتشرشده در زبان درخواست را با همان ساختار کاتالوگ و صفحه‌بندی برمی‌گرداند. `GET .../wishlist/ids` شناسه‌های ذخیره‌شده را برای نمایش وضعیت قلب‌ها می‌دهد.
- `PUT .../wishlist/{product}?locale=fa` محصول عمومی را به علاقه‌مندی‌های کاربر جاری اضافه می‌کند و `DELETE .../wishlist/{product}` آن را برای همان کاربر برمی‌دارد. هر دو پاسخ ۲۰۴ دارند و تکرار درخواست رکورد افزوده ایجاد نمی‌کند. محصولی که از انتشار خارج شود در فهرست عمومی کارت‌ها ظاهر نمی‌شود.

### اعلان‌های داخل سایت

- `PUT /api/{lang}/v1/account/notifications/read-all` همهٔ اعلان‌های معتبر حساب را خوانده‌شده می‌کند. فهرست با `filter=studio` یا `filter=restock` محدود می‌شود و عنوان و مسیر مقصد را برمی‌گرداند. مهلت نگهداری ۹۰ روز است.
- `GET /api/v1/admin/notifications/management` اعلان‌های پنل و خطاهای بخش‌های مجاز را می‌دهد. ویرایش قالب با `PUT .../templates/{event}` و متن‌های `fa` و `en` به مجوز تنظیمات نیاز دارد. `POST .../retry/{id}` به مجوز ویرایش بخش مربوط نیاز دارد.
- در توسعه و تست، `NOTICE_PREVIEW=true` پیش‌نمایش بله و پیامک را با وضعیت `simulated` در حافظهٔ موقت ثبت می‌کند. بدون سرویس متصل، خطا با وضعیت `failed` باقی می‌ماند.

- `GET /api/{lang}/v1/account/notifications` فهرست صفحه‌بندی‌شدهٔ اعلان‌های صاحب حساب با `id`، `kind`، `message`، `created_at` و `read_at` را برمی‌گرداند. `GET .../notifications/unread` شمارنده را با `{data: {count}}` می‌دهد. `PUT .../notifications/{id}/read` زمان خواندن را ثبت می‌کند. شناسهٔ متعلق به حساب دیگر پاسخ ۴۰۴ دارد.
- `GET /api/v1/admin/notifications/recipients?q=...` تا ۲۰ کاربر فعال بازار را پیدا می‌کند. `POST /api/v1/admin/notifications` به مجوز `marketplace.notifications.send` نیاز دارد و `request_id` از نوع UUID، `message` تا ۲۰۰۰ کاراکتر، و `audience` با مقدار `all` یا `selected` می‌گیرد. در ارسال انتخابی، `recipient_ids` الزامی است. پاسخ تعداد گیرندگان را در `data.sent_count` برمی‌گرداند. درخواست تکراری با همان شناسه و محتوا دوباره ارسال نمی‌شود و استفادهٔ مجدد از شناسه با محتوای متفاوت پاسخ ۴۰۹ دارد.
- نتیجهٔ درخواست فروش به صورت `seller_approved` یا `seller_rejected` در حساب متقاضی ثبت می‌شود. متن اعلان رد شامل دلیل ثبت‌شدهٔ ادمین است.

### دیدگاه‌ها و پرسش‌های حساب بازار

- `GET /api/{lang}/v1/account/comments` دیدگاه‌ها و پاسخ‌های ثبت‌شده با شناسهٔ حساب جاری را با متن ساده، زمان، وضعیت بررسی و اطلاعات مقالهٔ عمومی برمی‌گرداند. نتیجه خصوصی، صفحه‌بندی‌شده و از جدید به قدیم است.
- `POST /api/{lang}/v1/blog/comments` همچنان دیدگاه مهمان می‌پذیرد. اگر درخواست با توکن معتبر یک حساب فعال ارسال شود، مالکیت از همان توکن ثبت می‌شود. توکن نامعتبر پاسخ ۴۰۱ دارد. دیدگاه‌های مهمان بر اساس ایمیل یا نام به حسابی منتسب نمی‌شوند.
- `Terms` شکل `{data: {current, accepted, latest_acceptance}}` دارد. `current` شامل `version, body, effective_at` یا null است و `latest_acceptance` شامل `designer_id, version, accepted_at` یا null.
- `Profile` شکل `{data: {version, phone, avatar, translations}}` دارد. ترجمه با کلید زبان و فیلدهای `name, slug, description, status, published_at` در صورت وجود و آواتار nullable است.
- `TypeSettings` شامل `product_type, min_width, min_height, max_pixels, max_bytes, share_min_toman, share_max_toman, version` است.
- `Design` شامل `id, designer_id, product_type, created_at, updated_at, versions` و در فهرست `versions_count` است. فهرست فقط آخرین نسخهٔ هر طرح را می‌دهد. `Version` شامل `id, design_id, version, original_name, mime_type, width, height, size_bytes, sha256, created_at` و در نسخهٔ خوانده‌شده از DB فیلدهای `review_status, review_reason` است. مسیرهای ذخیره‌سازی در JSON حذف شده‌اند. stream با `Cache-Control: private, no-store` و `X-Content-Type-Options: nosniff` برمی‌گردد.
- `Product` شامل `id, name, review_status, review_reason, review_submitted_at, reviewed_at, version, updated_at, product_type` است. `ProductDetail` علاوه‌بر آن `design, share_toman, model_ids, models, translations, collection_ids, tag_ids` دارد. `models` از `id, name` و ترجمه از فیلدهای `name, description, slug, status, published_at` تشکیل می‌شود.
- `Taxonomy` شامل `id, designer_id, is_active, is_blocked, position` (در صورت وجود)، `version, created_at, updated_at, products_count, public_count, designer, image_url, translations` است. `TaxonomyDetail` علاوه‌بر آن `products: [{id, name, status, review_status}]` دارد.

### داشبورد، طرح‌های من و سفارش مجدد

همه پشت `auth:api` و فقط روی دادهٔ حساب جاری‌اند.

- `GET /api/{lang}/v1/account/waiting` موارد «منتظر تو» را می‌دهد: `{data: [{kind, order?, project?, line?, fields?}]}` با `kind` یکی از `payment, revision, contact, seller, profile`.
- `GET /api/{lang}/v1/account/saved-designs` برای هر طرح آماده `{id, product, variant, variants: [{id, price, color, size}], reason}` می‌دهد. `reason` یکی از `approval, design, stock, stopped` یا null است.
- `POST /api/{lang}/v1/account/saved-designs/{project}/cart` با `{variant_id, request_id?}` یک عدد به سبد می‌برد: `{added: 1}`.
- `PATCH /api/{lang}/v1/account/private-products/{job}` با `{name}` نام محصول خصوصیِ تأییدشدهٔ خودِ کاربر را عوض می‌کند. غیر از آن ۴۰۴.
- `GET /api/v1/editor-projects/{id}/model/{slug}?locale=` فقط برای صاحب طرح و فقط محصولی که در همان طرح است. شکل پاسخ همان `GET /api/v1/editor/{slug}` است و محصول متوقف‌شده را هم با موجودی صفر می‌دهد. ذخیرهٔ طرح روی همان محصول مجاز می‌ماند، ولی سبد آن را نمی‌پذیرد.
- `request_id` (uuid) در افزودن طرح، محصول خصوصی و سفارش مجدد باعث می‌شود تکرار همان فشردن دکمه نتیجهٔ قبلی را برگرداند.
- فهرست سفارش‌های حساب علاوه‌بر وضعیت سفارش، `paid_at` و `payment` (`unpaid, checking, review, refund_due, refunded, paid`) دارد.

## شکل خطا و تقدم بررسی‌ها

- مهمان `{status: false, code: "UNAUTHENTICATED", message}` با ۴۰۱. اعتبار نامعتبر ورود `{success: false, code: "INVALID_CREDENTIALS", message}` با ۴۰۱.
- خطای اعتبارسنجی `{status: false, code: "VALIDATION_ERROR", message, errors: {field: [message]}}` با ۴۲۲. خطای Spatie `{success: false, code: "FORBIDDEN", message}` با ۴۰۳. سایر خطاهای HTTP از renderer مشترک `{status: false, code: "ERROR", message}` می‌آیند.
- در ویرایش و حذف رده‌بندی، ویرایش رده‌بندی‌های محصول و بارگذاری نسخهٔ جدید طرح، نبود مالکیت پیش از اعتبارسنجی اصلی ۴۰۴ می‌دهد. در ذخیره، ارسال برای بررسی و حذف محصول validation اولیه زودتر انجام می‌شود. در رده‌بندی، parsing فیلد multipart با نام `payload` قبل از lookup انجام می‌شود.
- مسیرهای عمومی پروفایل و صفحات عمومی رده‌بندی زیر `/api/v1/designers/` و مسیرهای مدیریت طراح در ادمین، عضو فهرست مسیرهای پنل نیستند و در مقایسهٔ سراسری routeها بررسی می‌شوند.

## پوشش قرارداد و مالکیت

| خانوادهٔ مسیرها | تست Feature | بررسی مالکیت و دسترسی |
|---|---|---|
| همهٔ مسیرهای محافظت‌شده | `DesignerApiContractTest` | متد، مسیر، نام و middleware هر ۳۴ route، و پاسخ ۴۰۱ مهمان و ۴۰۳ طراح فاقد شرایط برای هر ۳۲ مسیر خصوصی |
| ورود، ثبت‌نام و قوانین | `DesignerAccountTest` و `DesignerApiContractTest` | ورود مشترک، رد و اصلاح درخواست، تصمیم روی نسخهٔ جاری، ارتقا و تعلیق فروش با حفظ شناسهٔ حساب، و خواندن و ثبت پذیرش برای کاربر جاری |
| پروفایل و داشبورد | `DesignerProfileTest` | تلاش با شناسهٔ طراح دیگر در query و ورودی، عدم تغییر پروفایل او و شمارندهٔ محدود به طراح |
| فایل و نسخه | `DesignFilesTest` و `DesignerApiContractTest` | فهرست، جزئیات، افزودن نسخه، پیش‌نمایش، دانلود و شناسهٔ نسخهٔ طرح دیگر زیر URL طرح خود |
| نوع و مدل قابل انتخاب | `DesignerProductWorkflowTest` و `DesignerApiContractTest` | تنظیمات و مدل‌های مجاز از کاتالوگ‌اند. دسترسی با گیت پنل و قیود نوع آزموده شده است. |
| محصول | `DesignerProductWorkflowTest`، `DesignerApiContractTest` و `ManageTaxonomyTest` | فهرست، جزئیات، ساخت با owner سمت سرور، ویرایش، حذف، submit، اتصال نسخه و رده‌بندی خارجی |
| Collection و Tag | `ManageTaxonomyTest` و `DesignerApiContractTest` | فهرست، ایجاد، جزئیات، ویرایش، حذف، جست‌وجوی گزینه‌های عضویت و رد شناسهٔ محصول خارجی برای هر دو نوع |
