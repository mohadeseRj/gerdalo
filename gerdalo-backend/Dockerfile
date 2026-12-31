# =========================================================
# Stage 1: Composer dependencies (PHP 8.4 - Debian)
# =========================================================
FROM php:8.4-cli AS composer-builder

WORKDIR /app

# System deps needed for composer (git/unzip)
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    unzip \
    zip \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Bring composer binary
COPY --from=composer:2.7 /usr/bin/composer /usr/bin/composer

# Copy only composer manifests first for better cache
COPY composer.json composer.lock ./

# Install production deps (no dev)
# ext-gd is not installed in this stage; the production stage has it and verifies it.
RUN composer install \
    --ignore-platform-req=ext-gd \
    --no-dev \
    --no-scripts \
    --no-autoloader \
    --prefer-dist \
    --optimize-autoloader

# Copy app source and generate optimized autoloader
COPY . .
RUN composer dump-autoload --optimize --no-dev


# =========================================================
# Stage 2: Production image (PHP 8.4 FPM + Nginx + Supervisor)
# =========================================================
FROM php:8.4-fpm AS production

# Install system dependencies (Debian)
RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx \
    supervisor \
    gettext-base \
    openssl \
    sqlite3 \
    libsqlite3-dev \
    libpng-dev \
    libjpeg-dev \
    libfreetype6-dev \
    libwebp-dev \
    libzip-dev \
    libicu-dev \
    libonig-dev \
    libcurl4-openssl-dev \
    zip \
    unzip \
    curl \
    ca-certificates \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

# Configure & install PHP extensions (GD with WebP for Intervention Image)
RUN docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_sqlite \
        pdo_mysql \
        gd \
        zip \
        intl \
        mbstring \
        curl \
        bcmath \
        opcache

# Install Redis extension via PECL (needs build tools)
RUN apt-get update && apt-get install -y --no-install-recommends \
    autoconf \
    build-essential \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apt-get purge -y --auto-remove autoconf build-essential \
    && rm -rf /var/lib/apt/lists/*

# Create application user (uid/gid 1000)
RUN groupadd -g 1000 www \
    && useradd -u 1000 -g 1000 -m -s /bin/bash www

# Set working directory
WORKDIR /var/www/html

# Copy PHP configuration
COPY docker/php/php.ini /usr/local/etc/php/conf.d/app.ini
COPY docker/php/opcache.ini /usr/local/etc/php/conf.d/opcache.ini
COPY docker/php/www.conf /usr/local/etc/php-fpm.d/www.conf

# Copy nginx configuration
COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
# Debian nginx reads /etc/nginx/conf.d/*.conf by default
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf

# Copy supervisor configuration
COPY docker/supervisor/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Copy application from composer-builder
COPY --from=composer-builder --chown=www:www /app .

# Fail the build if this image lacks a PHP extension the lock file requires
RUN --mount=type=bind,from=composer:2.7,source=/usr/bin/composer,target=/usr/local/bin/composer \
    composer check-platform-reqs --no-dev

# Create required directories and set permissions
RUN mkdir -p \
    storage/app/public \
    storage/framework/cache \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache \
    database \
    && chown -R www:www storage bootstrap/cache database \
    && chmod -R 775 storage bootstrap/cache

# Create SQLite database file
RUN touch database/database.sqlite && chown www:www database/database.sqlite

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=5 \
    CMD curl -f http://localhost/up || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]


# =========================================================
# Stage 3: Development image (adds tooling + Xdebug + dev deps)
# =========================================================
FROM production AS development

# Dev tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    vim \
    bash \
    git \
    && rm -rf /var/lib/apt/lists/*

# Install Xdebug (requires build tools)
RUN apt-get update && apt-get install -y --no-install-recommends \
    autoconf \
    build-essential \
    && pecl install xdebug \
    && docker-php-ext-enable xdebug \
    && apt-get purge -y --auto-remove autoconf build-essential \
    && rm -rf /var/lib/apt/lists/*

# Copy Xdebug configuration
COPY docker/php/xdebug.ini /usr/local/etc/php/conf.d/xdebug.ini

# Bring composer (for dev installs)
COPY --from=composer:2.7 /usr/bin/composer /usr/bin/composer

# Install dev dependencies too (if you want dev inside container)
RUN composer install --optimize-autoloader

ENV APP_ENV=local
ENV APP_DEBUG=true

ENTRYPOINT []
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]

USER www
