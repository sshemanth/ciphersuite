#!/usr/bin/env bash
# Pull and roll the production stack. Run from /opt/ciphersuite as the deploy user.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose --env-file .env.production -f docker-compose.prod.yml)
IMAGE="$(grep -E '^APP_IMAGE=' .env.production 2>/dev/null | cut -d= -f2- || true)"
IMAGE="${IMAGE:-${APP_IMAGE:-ghcr.io/sshemanth/ciphersuite:main}}"

if [[ -n "${GHCR_TOKEN:-}" && -n "${GHCR_USER:-}" ]]; then
  printf '%s' "${GHCR_TOKEN}" | docker login ghcr.io -u "${GHCR_USER}" --password-stdin
fi

if [[ "${SKIP_PULL:-0}" != "1" ]]; then
  "${COMPOSE[@]}" pull app
fi
"${COMPOSE[@]}" up -d --remove-orphans

for _ in $(seq 1 30); do
  if "${COMPOSE[@]}" ps app | grep -q 'healthy'; then
    "${COMPOSE[@]}" ps
    docker image prune -f >/dev/null
    echo "deployed ${IMAGE}"
    exit 0
  fi
  sleep 3
done

"${COMPOSE[@]}" ps
"${COMPOSE[@]}" logs --tail=100 app
echo "app did not become healthy" >&2
exit 1
