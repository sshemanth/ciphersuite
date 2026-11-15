#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CipherSuite - Universal 1-Click Restore & Migration Utility
# Restores state and restarts containers on any cloud provider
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

# Stop containers if running
if command -v docker &> /dev/null && docker compose version &> /dev/null; then
  docker compose down || true
fi

# Extract archive
tar -xzf "$ARCHIVE_PATH"

echo "✓ Data and configurations restored."

# Launch stack
if [ -f "./deploy.sh" ]; then
  chmod +x ./deploy.sh
  ./deploy.sh
else
  docker compose up -d --build
fi

echo -e "\n✓ Cloud migration complete! Stack is live."
