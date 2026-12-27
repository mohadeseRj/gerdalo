# Gerdalo Backend

Laravel API backend for the Gerdalo website boilerplate.

## Quick Start (Production Docker)

```bash
git clone <repo-url>
cd gerdalo-backend
chmod +x docker/up-prod.sh
./docker/up-prod.sh up -d --build
```

The app will be available at **http://localhost:6566** once containers are healthy (first boot may take up to 2 minutes for migrations and seeding).

| | |
|---|---|
| **URL** | http://localhost:6566 |
| **Admin** | admin@example.com / 09127654321 / 11223344 |
| **Health** | http://localhost:6566/up |

No host `.env` file is required. Secrets and database credentials are managed inside Docker.

Use `./docker/up-prod.sh` instead of `docker compose -f docker-compose.prod.yml` for all production commands below.

## Change port (one-time)

Edit `docker/compose.env` and set `APP_PORT` to your desired port:

```env
APP_PORT=6566
```

Then redeploy:

```bash
./docker/up-prod.sh up -d --build
```

## Public media URLs (required in production)

API media links (blog images, avatars, favicon, …) use `MEDIA_URL`, not the browser's current host.

Edit `docker/compose.env`:

```env
APP_URL=https://api.example.com
MEDIA_URL=https://media.example.com
```

- `APP_URL` — public API origin
- `MEDIA_URL` — public origin that serves `/storage/...` (CDN or media subdomain pointing at the same files)

Then restart and clear config cache:

```bash
./docker/up-prod.sh up -d
./docker/up-prod.sh exec app rm -f bootstrap/cache/config.php
./docker/up-prod.sh restart app
```

Verify:

```bash
./docker/up-prod.sh exec app php artisan tinker --execute="echo config('app.media_url');"
```

Media URLs in API responses should look like `https://media.example.com/storage/images/...`.

## JWT login (`Token has expired` on login)

Access tokens require a positive `JWT_TTL` (minutes). If it is missing or `0`, login fails with `Token has expired`.

Production containers set `JWT_TTL=10080` (7 days) from `docker/env.template` on bootstrap, and `entrypoint.sh` patches empty/zero values on restart.

After deploy, restart the app container so the patch runs:

```bash
./docker/up-prod.sh restart app
./docker/up-prod.sh exec app rm -f bootstrap/cache/config.php
```

## Local development

For the local API with PHP OPcache, run `php scripts/serve-local.php` from the backend directory.
It listens on localhost:8000 (or the port supplied as the first argument) and checks for PHP file changes on each request.
The PHP installation must include Zend OPcache. Set `TELESCOPE_ENABLED=false` in the local environment to disable profiling.

Use PHP 8.4 for local development to match the project Docker image. Run `php -v` before starting Laravel.

On Windows, if `php -v` still reports PHP 8.6, use `where.exe php` to identify the executable. Replace the PHP 8.6 directory in your Windows user PATH with the PHP 8.4 directory and fully restart your terminal or code editor. Verify `php -v` again, then run `php artisan serve`.

If the blog reports a network error while the API returns HTTP 200, inspect the response from `/api/fa/v1/blog`. PHP 8.6 can prepend deprecation warnings from Laravel to the JSON body when `display_errors` is enabled. Restart the local backend with PHP 8.4 and verify that the endpoint returns valid JSON.

```bash
cd gerdalo-backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

Or with Docker Compose (dev stack):

```bash
docker compose up -d --build
```

## Panel path

The website dashboard lives under `/grdl-pnl`. Nginx edge auth (if enabled) protects that path and `/authentication`.
