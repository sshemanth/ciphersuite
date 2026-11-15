#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CipherSuite - Universal 1-Click Backup Utility
# Packages database, configuration, and state for instant cloud migration
# ==============================================================================

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/ciphersuite_backup_${TIMESTAMP}.tar.gz"

mkdir -p "$BACKUP_DIR"

echo "Creating CipherSuite portable backup..."

# Safely copy SQLite database with WAL checkpoint if sqlite3 is available
if command -v sqlite3 &> /dev/null && [ -f ./data/bizsuite.db ]; then
  sqlite3 ./data/bizsuite.db "PRAGMA wal_checkpoint(TRUNCATE);" || true
fi

tar -czf "$BACKUP_FILE" \
  --exclude="node_modules" \
  --exclude=".git" \
  --exclude="backups" \
  --exclude="dist" \
  data/ \
  .env \
  Caddyfile \
  docker-compose.yml \
  Dockerfile

BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)

echo -e "\n✓ Backup successfully created!"
echo "• File: $BACKUP_FILE ($BACKUP_SIZE)"
echo -e "\nTo migrate to another cloud server:"
echo "1. scp $BACKUP_FILE user@<NEW_SERVER_IP>:~/"
echo "2. SSH into new server and run:"
echo "   mkdir -p ciphersuite && tar -xzf $(basename "$BACKUP_FILE") -C ciphersuite && cd ciphersuite && ./deploy.sh"
