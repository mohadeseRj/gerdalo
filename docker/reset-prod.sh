#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE_ENV="docker/compose.env"
COMPOSE_PROJECT_NAME="$(grep '^COMPOSE_PROJECT_NAME=' "${COMPOSE_ENV}" | cut -d= -f2-)"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-gerdalo}"
APP_CONTAINER="${COMPOSE_PROJECT_NAME}-app-prod"
APP_PORT="$(grep '^APP_PORT=' "${COMPOSE_ENV}" | cut -d= -f2-)"
APP_PORT="${APP_PORT:-6566}"
REDIS_PASSWORD="$(grep '^REDIS_PASSWORD=' "${COMPOSE_ENV}" | cut -d= -f2-)"

YES=false
for arg in "$@"; do
  if [ "$arg" = "-y" ] || [ "$arg" = "--yes" ]; then
    YES=true
  fi
done

if [ "$YES" != true ]; then
  echo "This will STOP all containers and DELETE all production volumes:"
  echo "  - MySQL database"
  echo "  - Redis data"
  echo "  - App .env secrets (env-persist)"
  echo "  - Uploaded files in storage"
  echo "  - Project: ${COMPOSE_PROJECT_NAME}"
  echo ""
  read -r -p "Type 'reset' to continue: " confirm
  if [ "$confirm" != "reset" ]; then
    echo "Aborted."
    exit 1
  fi
fi

echo "Stopping and removing containers + volumes..."
./docker/up-prod.sh down -v --remove-orphans

echo "Rebuilding and starting fresh stack..."
./docker/up-prod.sh up -d --build

echo "Waiting for app container (${APP_CONTAINER}) to become healthy..."
attempts=0
max_attempts=60
while true; do
  if ! docker inspect --format='{{.State.Running}}' "${APP_CONTAINER}" 2>/dev/null | grep -q true; then
    echo "App container is not running. Recent logs:"
    ./docker/up-prod.sh logs --tail=80 app || true
    exit 1
  fi
  health="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "${APP_CONTAINER}" 2>/dev/null || echo missing)"
  if [ "$health" = "healthy" ] || [ "$health" = "none" ]; then
    break
  fi
  attempts=$((attempts + 1))
  if [ "$attempts" -ge "$max_attempts" ]; then
    echo "App container did not become healthy in time (status: ${health})."
    ./docker/up-prod.sh ps
    ./docker/up-prod.sh logs --tail=80 app
    exit 1
  fi
  sleep 3
done

sleep 15

echo ""
echo "Health check:"
curl -sf "http://localhost:${APP_PORT}/up" && echo " OK" || echo " FAILED"

echo ""
echo "Redis:"
./docker/up-prod.sh exec redis redis-cli -a "${REDIS_PASSWORD}" ping

echo ""
echo "Login test:"
curl -s -X POST "http://localhost:${APP_PORT}/api/en/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"11223344"}'
echo ""

echo ""
echo "Done. Admin: admin@example.com / 11223344"
