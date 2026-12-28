#!/bin/sh
set -eu

# Render provides DATABASE_URL as postgres(ql)://user:pass@host[:port]/db.
# Derive JDBC settings for Keycloak when KC_DB_URL is not explicitly set.
if [ -z "${KC_DB_URL:-}" ] && [ -n "${DATABASE_URL:-}" ]; then
  stripped="${DATABASE_URL#postgresql://}"
  stripped="${stripped#postgres://}"
  creds="${stripped%%@*}"
  host_and_db="${stripped#*@}"
  host_and_db="${host_and_db%%\?*}"

  export KC_DB_USERNAME="${KC_DB_USERNAME:-${creds%%:*}}"
  export KC_DB_PASSWORD="${KC_DB_PASSWORD:-${creds#*:}}"
  export KC_DB_URL="jdbc:postgresql://${host_and_db}?sslmode=require"
fi

# Bind Keycloak to Render's dynamically assigned PORT when present.
export KC_HTTP_PORT="${PORT:-8080}"

exec /opt/keycloak/bin/kc.sh start --optimized --import-realm
