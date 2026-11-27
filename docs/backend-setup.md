# بازسازی کش پکیج‌های Laravel
پس از `composer install --no-scripts` در gerdalo-backend اجرا کنید:

```powershell
php artisan package:discover
```
این دستور manifest پکیج‌ها را بازسازی می‌کند تا providerهایی مانند Spatie Permission به Gate وصل شوند. جایگزین migration یا seeder نیست. vendor و فایل‌های تولیدی bootstrap/cache را commit نکنید.
