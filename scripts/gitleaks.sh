#!/bin/sh
# Runs gitleaks through its official Docker image (pinned version).
# Usage: scripts/gitleaks.sh [staged|history]
set -eu

IMAGE="ghcr.io/gitleaks/gitleaks:v8.30.1"
MODE="${1:-history}"

if ! docker info >/dev/null 2>&1; then
  echo "gitleaks: Docker is not running. Start Docker to scan for secrets." >&2
  exit 1
fi

case "$MODE" in
  staged) ARGS="git --pre-commit --staged" ;;
  history) ARGS="git" ;;
  *) echo "gitleaks: unknown mode '$MODE' (use staged|history)" >&2; exit 2 ;;
esac

# shellcheck disable=SC2086
exec docker run --rm -v "$(git rev-parse --show-toplevel):/repo" -w /repo \
  "$IMAGE" $ARGS --redact --no-banner --verbose
