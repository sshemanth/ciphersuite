#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CipherSuite - Universal 1-Click Backup Utility
# Packages CipherSuite DB, Hyperswitch DB, and configurations for instant migration
# ==============================================================================

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/ciphersuite_backup_${TIMESTAMP}.tar.gz"
TEMP_DUMP_DIR="${BACKUP_DIR}/temp_${TIMESTAMP}"

mkdir -p "$BACKUP_DIR"
mkdir -p "$TEMP_DUMP_DIR"

echo "Creating CipherSuite portable backup..."

# 1. Safely checkpoint SQLite database if sqlite3 is available
if command -v sqlite3 &> /dev/null && [ -f ./data/bizsuite.db ]; then
  sqlite3 ./data/bizsuite.db "PRAGMA wal_checkpoint(TRUNCATE);" || true
fi

# 2. Dump Hyperswitch PostgreSQL if container is running
if docker ps --format '{{.Names}}' | grep -q "hyperswitch-pg"; then
  echo "Dumping Hyperswitch PostgreSQL database..."
  docker exec hyperswitch-pg pg_dump -U hyperswitch_user hyperswitch_db > "${TEMP_DUMP_DIR}/hyperswitch_dump.sql" || true
elif docker ps --format '{{.Names}}' | grep -q "pg-1"; then
  echo "Dumping Hyperswitch pg-1 database..."
  docker exec hyperswitch-pg-1 pg_dump -U db_user hyperswitch_db > "${TEMP_DUMP_DIR}/hyperswitch_dump.sql" || true
fi

# 3. Create compressed archive
tar -czf "$BACKUP_FILE" \
  --exclude="node_modules" \
  --exclude=".git" \
  --exclude="backups" \
  --exclude="dist" \
  data/ \
  .env \
  Caddyfile \
  docker-compose.yml \
  Dockerfile \
  -C "$TEMP_DUMP_DIR" .

rm -rf "$TEMP_DUMP_DIR"

BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)

echo -e "\n✓ Unified Backup successfully created!"
echo "• File: $BACKUP_FILE ($BACKUP_SIZE)"
echo -e "\nTo migrate to another cloud server:"
echo "1. scp $BACKUP_FILE user@<NEW_SERVER_IP>:~/"
echo "2. SSH into new server and run:"
echo "   git clone https://github.com/sshemanth/CipherSuite.git && cd CipherSuite && ./restore.sh ~/$BACKUP_FILE"
