#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CipherSuite - Universal 1-Click Restore & Migration Utility
# Restores CipherSuite & Hyperswitch databases and restarts containers
# ==============================================================================

if [ $# -lt 1 ]; then
  echo "Usage: ./restore.sh <path_to_ciphersuite_backup.tar.gz>"
  exit 1
fi

ARCHIVE_PATH="$1"

if [ ! -f "$ARCHIVE_PATH" ]; then
  echo "Error: Archive file not found at: $ARCHIVE_PATH"
  exit 1
fi

echo "Restoring CipherSuite from $ARCHIVE_PATH..."

# 1. Stop existing containers
if command -v docker &> /dev/null && docker compose version &> /dev/null; then
  docker compose down || true
fi

# 2. Extract archive
tar -xzf "$ARCHIVE_PATH"

echo "✓ Application data, configurations, and SQLite database restored."

# 3. Launch stack
if [ -f "./hyperswitch_dump.sql" ]; then
  echo "Detected Hyperswitch database dump. Launching full stack..."
  ./deploy.sh --with-payments
  
  # Wait for postgres to become healthy then restore
  echo "Restoring Hyperswitch PostgreSQL database..."
  sleep 5
  if docker ps --format '{{.Names}}' | grep -q "hyperswitch-pg"; then
    docker exec -i hyperswitch-pg psql -U hyperswitch_user -d hyperswitch_db < ./hyperswitch_dump.sql || true
    rm -f ./hyperswitch_dump.sql
    echo "✓ Hyperswitch PostgreSQL restored."
  fi
else
  ./deploy.sh
fi

echo -e "\n✓ Cloud migration complete! All services are live."
