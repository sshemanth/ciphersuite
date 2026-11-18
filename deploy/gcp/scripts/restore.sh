#!/usr/bin/env bash
# DESTRUCTIVE restore of the latest replica over the live database.
# Usage: ./restore.sh --yes
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" != "--yes" ]]; then
  echo "Refusing to overwrite the live database. Re-run with --yes." >&2
  exit 1
fi

: "${BACKUP_BUCKET:?set BACKUP_BUCKET}"
PREFIX="${BACKUP_PREFIX:-ciphersuite/bizsuite.db}"

COMPOSE=(docker compose --env-file .env.production -f docker-compose.prod.yml)
"${COMPOSE[@]}" stop app litestream || true

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
[[ -f data/bizsuite.db ]] && cp -a data/bizsuite.db "data/bizsuite.db.pre-restore-${STAMP}"

docker run --rm \
  -e GOOGLE_APPLICATION_CREDENTIALS \
  -v "$PWD/data:/data" \
  litestream/litestream:0.3.13 \
  restore -o /data/bizsuite.db.restore "gcs://${BACKUP_BUCKET}/${PREFIX}"

sqlite3 data/bizsuite.db.restore "PRAGMA integrity_check;" | grep -qx ok
mv data/bizsuite.db.restore data/bizsuite.db
rm -f data/bizsuite.db-wal data/bizsuite.db-shm

"${COMPOSE[@]}" up -d
echo "restored backup from ${STAMP}; previous DB kept as data/bizsuite.db.pre-restore-${STAMP}"
