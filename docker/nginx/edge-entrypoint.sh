#!/bin/sh
set -eu

HTPASSWD_FILE="/etc/nginx/.htpasswd_panel"
CONF_TEMPLATE="/etc/nginx/templates/default.conf.template"
CONF_OUT="/etc/nginx/conf.d/default.conf"

if [ -z "${PANEL_USER:-}" ] || [ -z "${PANEL_PASSWORD:-}" ]; then
  echo "PANEL_USER and PANEL_PASSWORD must be set (docker/compose.env)."
  exit 1
fi

if [ -z "${FRONTEND_UPSTREAM:-}" ]; then
  echo "FRONTEND_UPSTREAM must be set (docker/compose.env)."
  exit 1
fi

if [ -z "${BACKEND_UPSTREAM:-}" ]; then
  BACKEND_UPSTREAM="http://app:80"
fi

HASH="$(openssl passwd -apr1 "$PANEL_PASSWORD")"
printf '%s:%s\n' "$PANEL_USER" "$HASH" > "$HTPASSWD_FILE"
chmod 644 "$HTPASSWD_FILE"

export BACKEND_UPSTREAM FRONTEND_UPSTREAM
envsubst '${BACKEND_UPSTREAM} ${FRONTEND_UPSTREAM}' < "$CONF_TEMPLATE" > "$CONF_OUT"

exec nginx -g "daemon off;"
