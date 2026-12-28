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
  # Use sslmode=prefer so both Render internal (non-TLS) and external (TLS) Postgres URLs work.
  export KC_DB_URL="jdbc:postgresql://${host_and_db}?sslmode=prefer"
fi

# Fallback to Render's built-in external URL when KC_HOSTNAME is not set explicitly.
if [ -z "${KC_HOSTNAME:-}" ] && [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export KC_HOSTNAME="${RENDER_EXTERNAL_URL}"
fi

# Ensure the dedicated Keycloak schema exists in shared Postgres before starting.
if [ -n "${KC_DB_URL:-}" ] && [ -n "${KC_DB_SCHEMA:-}" ]; then
  PG_JAR="$(ls /opt/keycloak/lib/lib/main/org.postgresql.postgresql-*.jar 2>/dev/null | head -n 1 || true)"
  if [ -n "${PG_JAR}" ]; then
    java -cp "/opt/keycloak:${PG_JAR}" EnsureSchema
  fi
fi

# Bind Keycloak to Render's dynamically assigned PORT when present.
export KC_HTTP_PORT="${PORT:-8080}"

exec /opt/keycloak/bin/kc.sh start --optimized --import-realm
