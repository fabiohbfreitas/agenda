#!/usr/bin/env sh
# Starts isolated test infra (Postgres + Keycloak), applies Prisma migrations,
# rebuilds web with test OIDC settings, runs Playwright E2E, and always tears down.
set -eu

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/infra/docker-compose.test.yml"
PROJECT_NAME="agenda-test"

cleanup() {
  docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

if ! docker info >/dev/null 2>&1; then
  echo "verify-full: Docker is not running." >&2
  exit 1
fi

export DATABASE_URL="postgresql://agenda:agenda_test_password@127.0.0.1:5433/agenda_test?schema=public"
export KEYCLOAK_ISSUER="http://127.0.0.1:8081/realms/agenda"
export KEYCLOAK_CLIENT_ID="agenda-web"
export VITE_OIDC_AUTHORITY="$KEYCLOAK_ISSUER"
export VITE_OIDC_CLIENT_ID="$KEYCLOAK_CLIENT_ID"
export PORT="3002"
export API_PROXY_TARGET="http://127.0.0.1:3002"
export WEB_PORT="5174"
export BASE_URL_LOCAL="http://127.0.0.1:5174"
export SMTP_HOST="127.0.0.1"
export SMTP_PORT="1026"
export SMTP_FROM="Agenda <noreply@agenda.local>"
export MAILPIT_URL="http://127.0.0.1:8026"

echo "verify-full: starting test Postgres and Keycloak..."
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" up -d --wait

echo "verify-full: applying Prisma migrations..."
pnpm --filter @agenda/api exec prisma migrate deploy

echo "verify-full: rebuilding web with test OIDC authority..."
pnpm --filter @agenda/web build

echo "verify-full: running Playwright E2E..."
pnpm --filter @agenda/e2e test:e2e
