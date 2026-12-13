#!/bin/bash
set -euo pipefail

cd /var/www/html

ENV_PERSIST_DIR="/var/www/html/env-persist"
ENV_FILE="${ENV_PERSIST_DIR}/.env"

setup_env_link() {
    mkdir -p "${ENV_PERSIST_DIR}"
    ln -sfn "${ENV_FILE}" /var/www/html/.env
}

patch_env_file_value() {
    local key="$1"
    local value="$2"
    local escaped
    escaped="$(printf '%s' "${value}" | sed -e 's/[\\/&|]/\\&/g')"

    if grep -q "^${key}=" "${ENV_FILE}"; then
        sed -i "s|^${key}=.*|${key}=${escaped}|" "${ENV_FILE}"
    else
        echo "${key}=${value}" >> "${ENV_FILE}"
    fi
}

patch_env_runtime_defaults() {
    if [ ! -f "${ENV_FILE}" ]; then
        return
    fi

    sed -i 's|^LOG_CHANNEL=.*|LOG_CHANNEL=stderr|' "${ENV_FILE}"

    # Empty/missing JWT_TTL becomes 0 inside tymon/jwt-auth and breaks login.
    if ! grep -qE '^JWT_TTL=[1-9][0-9]*$' "${ENV_FILE}"; then
        if grep -qE '^JWT_TTL=' "${ENV_FILE}"; then
            sed -i 's|^JWT_TTL=.*|JWT_TTL=10080|' "${ENV_FILE}"
        else
            printf '\nJWT_TTL=10080\n' >> "${ENV_FILE}"
        fi
    fi

    local key value
    for key in DB_DATABASE DB_USERNAME DB_PASSWORD REDIS_HOST REDIS_PORT REDIS_PASSWORD APP_URL MEDIA_URL FRONTEND_URL APP_PORT; do
        value="${!key:-}"
        if [ -z "${value}" ] || [ "${value}" = "null" ]; then
            continue
        fi
        patch_env_file_value "${key}" "${value}"
    done
}

verify_redis_connection() {
    if [ -z "${REDIS_PASSWORD:-}" ] || [ "${REDIS_PASSWORD}" = "null" ]; then
        echo "REDIS_PASSWORD is missing in container environment."
        exit 1
    fi

    php -r "
        try {
            \$redis = new Redis();
            \$redis->connect('${REDIS_HOST:-redis}', (int) '${REDIS_PORT:-6379}', 2);
            \$redis->auth('${REDIS_PASSWORD}');
            \$redis->ping();
            exit(0);
        } catch (Throwable \$e) {
            fwrite(STDERR, \$e->getMessage() . PHP_EOL);
            exit(1);
        }
    "
}

ensure_runtime_permissions() {
    mkdir -p \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache

    chown -R www:www storage bootstrap/cache env-persist 2>/dev/null || true
    chmod -R 775 storage bootstrap/cache
    if [ -f "${ENV_FILE}" ]; then
        chown www:www "${ENV_FILE}"
        chmod 644 "${ENV_FILE}"
    fi
}

wait_for_mysql() {
    local attempts=0
    local max_attempts=30
    echo "Waiting for MySQL..."
    until php -r "
        try {
            new PDO(
                'mysql:host=${DB_HOST};port=${DB_PORT:-3306}',
                '${DB_USERNAME}',
                '${DB_PASSWORD}'
            );
            exit(0);
        } catch (Throwable \$e) {
            exit(1);
        }
    " 2>/dev/null; do
        attempts=$((attempts + 1))
        if [ "$attempts" -ge "$max_attempts" ]; then
            echo "MySQL not available after ${max_attempts} attempts."
            exit 1
        fi
        sleep 2
    done
    echo "MySQL is ready."
}

wait_for_redis() {
    local attempts=0
    local max_attempts=30
    echo "Waiting for Redis..."
    until php -r "
        try {
            \$redis = new Redis();
            \$redis->connect('${REDIS_HOST}', (int) '${REDIS_PORT:-6379}', 2);
            \$redis->auth('${REDIS_PASSWORD}');
            \$redis->ping();
            exit(0);
        } catch (Throwable \$e) {
            exit(1);
        }
    " 2>/dev/null; do
        attempts=$((attempts + 1))
        if [ "$attempts" -ge "$max_attempts" ]; then
            echo "Redis not available after ${max_attempts} attempts."
            exit 1
        fi
        sleep 2
    done
    echo "Redis is ready."
}

wait_for_env() {
    local attempts=0
    local max_attempts=60
    setup_env_link
    echo "Waiting for application .env..."
    while [ ! -f "${ENV_FILE}" ] || ! grep -q '^APP_KEY=base64:' "${ENV_FILE}" 2>/dev/null; do
        attempts=$((attempts + 1))
        if [ "$attempts" -ge "$max_attempts" ]; then
            echo "Application .env not ready after ${max_attempts} attempts."
            exit 1
        fi
        sleep 2
    done
    patch_env_runtime_defaults
    ensure_runtime_permissions
    echo "Application .env is ready."
}

env_needs_bootstrap() {
    setup_env_link
    [ ! -f "${ENV_FILE}" ] || ! grep -q '^APP_KEY=base64:' "${ENV_FILE}" 2>/dev/null
}

render_env() {
    export APP_PORT="${APP_PORT:-6566}"
    export APP_URL="${APP_URL:-http://localhost:${APP_PORT}}"
    export MEDIA_URL="${MEDIA_URL:-${APP_URL}}"
    export FRONTEND_URL="${FRONTEND_URL:-${APP_URL}}"
    export DB_DATABASE="${DB_DATABASE:-gerdalo}"
    export DB_USERNAME="${DB_USERNAME:-gerdalo}"
    export DB_PASSWORD="${DB_PASSWORD:-}"
    export REDIS_HOST="${REDIS_HOST:-redis}"
    export REDIS_PORT="${REDIS_PORT:-6379}"
    export REDIS_PASSWORD="${REDIS_PASSWORD:-}"
    mkdir -p "${ENV_PERSIST_DIR}"
    envsubst < /var/www/html/docker/env.template > "${ENV_FILE}"
    ln -sfn "${ENV_FILE}" /var/www/html/.env
}

generate_secrets() {
    php artisan key:generate --force --no-interaction

    local jwt_secret
    jwt_secret="$(openssl rand -base64 48)"
    sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${jwt_secret}|" "${ENV_FILE}"
}

bootstrap_app() {
    setup_env_link
    wait_for_mysql
    wait_for_redis

    local needs_bootstrap=false
    if env_needs_bootstrap; then
        needs_bootstrap=true
        echo "Bootstrapping application environment..."
        render_env
        generate_secrets
    fi

    patch_env_runtime_defaults
    rm -f bootstrap/cache/config.php 2>/dev/null || true

    verify_redis_connection
    echo "Redis connection verified."

    ensure_runtime_permissions

    echo "Running database migrations..."
    php artisan migrate --force --no-interaction

    if [ "${needs_bootstrap}" = true ]; then
        echo "Seeding database..."
        php artisan db:seed --class=Database\\Seeders\\DockerProductionSeeder --force --no-interaction
    fi

    php artisan storage:link --force --no-interaction 2>/dev/null || true
    if [ ! -L public/storage ] && [ ! -d public/storage ]; then
        ln -sfn /var/www/html/storage/app/public /var/www/html/public/storage
    fi
    ensure_runtime_permissions

    echo "Bootstrap complete."
    if [ "${needs_bootstrap}" = true ]; then
        echo "Admin login: admin@example.com / 11223344"
    fi
}

if [ "${CONTAINER_ROLE:-app}" != "app" ]; then
    wait_for_env
    exec "$@"
fi

bootstrap_app
exec "$@"
