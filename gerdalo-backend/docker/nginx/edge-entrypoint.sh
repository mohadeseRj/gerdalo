#!/bin/sh
set -eu

CONF_TEMPLATE="/etc/nginx/templates/default.conf.template"
CONF_OUT="/etc/nginx/conf.d/default.conf"

if [ -z "${FRONTEND_UPSTREAM:-}" ]; then
  echo "FRONTEND_UPSTREAM must be set (docker/compose.env)."
  exit 1
fi

if [ -z "${BACKEND_UPSTREAM:-}" ]; then
  BACKEND_UPSTREAM="http://app:80"
fi

export BACKEND_UPSTREAM FRONTEND_UPSTREAM
envsubst '${BACKEND_UPSTREAM} ${FRONTEND_UPSTREAM}' < "$CONF_TEMPLATE" > "$CONF_OUT"

exec nginx -g "daemon off;"
