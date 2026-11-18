#!/usr/bin/env bash
# Non-destructive backup verification: restore the latest replica to a scratch
# file, run SQLite integrity checks, and print row counts. Run monthly.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${BACKUP_BUCKET:?set BACKUP_BUCKET}"
PREFIX="${BACKUP_PREFIX:-ciphersuite/bizsuite.db}"
SCRATCH="$(mktemp -d)"
chmod 0755 "${SCRATCH}"
trap 'rm -rf "${SCRATCH}"' EXIT

docker run --rm -u 0:0 \
  -e GOOGLE_APPLICATION_CREDENTIALS \
  -v "${SCRATCH}:/restore" \
  litestream/litestream:0.3.13 \
  restore -o /restore/verify.db "gcs://${BACKUP_BUCKET}/${PREFIX}"

docker run --rm -u 0:0 -v "${SCRATCH}:/restore" alpine:3.20 sh -c '
  set -eu
  apk add --no-cache sqlite >/dev/null
  test -s /restore/verify.db
  echo "integrity: $(sqlite3 /restore/verify.db "PRAGMA integrity_check;")"
  echo "companies: $(sqlite3 /restore/verify.db "SELECT count(*) FROM companies;")"
  echo "users: $(sqlite3 /restore/verify.db "SELECT count(*) FROM users;")"
  echo "invoices: $(sqlite3 /restore/verify.db "SELECT count(*) FROM fin_invoices;")"
'
echo "backup drill passed"
