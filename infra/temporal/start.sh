#!/bin/sh
set -eu
# The official auto-setup image consumes POSTGRES_PWD, not a _FILE setting.
# Read the Docker secret at launch instead of interpolating it into Compose.
secret_path="${TEMPORAL_POSTGRES_PASSWORD_FILE:-/run/secrets/temporal-postgres-password}"
[ -r "$secret_path" ] || { echo 'Temporal PostgreSQL secret is unavailable.' >&2; exit 1; }
POSTGRES_PWD="$(cat "$secret_path")"
[ "${#POSTGRES_PWD}" -ge 32 ] || { echo 'Temporal PostgreSQL secret is too short.' >&2; exit 1; }
export POSTGRES_PWD
exec /etc/temporal/entrypoint.sh autosetup
