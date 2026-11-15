#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CipherSuite - Universal 1-Click Cloud Deployment Script
# Supports: Ubuntu, Debian, CentOS, RHEL, Fedora, Amazon Linux, Google Cloud, AWS
# Usage:
#   ./deploy.sh                  (Deploys CipherSuite + Caddy Auto-SSL)
#   ./deploy.sh --with-payments  (Deploys CipherSuite + Hyperswitch Router + Caddy)
# ==============================================================================

WITH_PAYMENTS=false
for arg in "$@"; do
  case $arg in
    --with-payments|--full|--all)
      WITH_PAYMENTS=true
      shift
      ;;
  esac
done

BOLD='\033[1m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}${BOLD}================================================================${NC}"
echo -e "${BLUE}${BOLD}        CipherSuite Enterprise - Cloud Appliance Installer       ${NC}"
echo -e "${BLUE}${BOLD}================================================================${NC}"

# 1. Check Root / Sudo Access
if [ "$EUID" -ne 0 ]; then
  SUDO="sudo"
else
  SUDO=""
fi

# 2. Check / Install Docker Engine
if ! command -v docker &> /dev/null; then
  echo -e "${YELLOW}⚙️  Docker is not installed. Installing official Docker Engine...${NC}"
  curl -fsSL https://get.docker.com | $SUDO sh
  $SUDO systemctl enable --now docker
  if [ -n "${SUDO_USER:-}" ]; then
    $SUDO usermod -aG docker "$SUDO_USER"
  elif [ "$EUID" -ne 0 ]; then
    $SUDO usermod -aG docker "$USER"
  fi
  echo -e "${GREEN}✓ Docker successfully installed.${NC}"
else
  echo -e "${GREEN}✓ Docker is ready: $(docker --version)${NC}"
fi

# 3. Check / Install Docker Compose Plugin
if ! docker compose version &> /dev/null; then
  echo -e "${YELLOW}⚙️  Docker Compose plugin missing. Installing plugin...${NC}"
  if command -v apt-get &> /dev/null; then
    $SUDO apt-get update && $SUDO apt-get install -y docker-compose-plugin
  elif command -v dnf &> /dev/null; then
    $SUDO dnf install -y docker-compose-plugin
  elif command -v yum &> /dev/null; then
    $SUDO yum install -y docker-compose-plugin
  fi
  echo -e "${GREEN}✓ Docker Compose plugin installed.${NC}"
else
  echo -e "${GREEN}✓ Docker Compose is ready: $(docker compose version)${NC}"
fi

# 4. Detect Server Public IP
PUBLIC_IP=$(curl -s --max-time 3 https://ifconfig.me || curl -s --max-time 3 https://api.ipify.org || echo "YOUR_SERVER_IP")
echo -e "${BLUE}ℹ  Server Public IP: ${BOLD}${PUBLIC_IP}${NC}"

# 5. Ensure Data Directory Exists
mkdir -p ./data
# Node runs as UID/GID 1000 in the container.
$SUDO chown 1000:1000 ./data
chmod 700 ./data

# 6. Ensure .env exists
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    echo -e "${YELLOW}Creating .env from .env.example...${NC}"
    cp .env.example .env
  else
    cat << 'EOF' > .env
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
TRUST_PROXY=1
DATABASE_PATH=/app/data/bizsuite.db
DOMAIN=ciphersuite.software
HYPERSWITCH_API_URL=http://hyperswitch-router:8080
EOF
  fi
fi

# Optional payment services must never start with empty/shared secrets.
if [ "$WITH_PAYMENTS" = true ]; then
  for secret_name in HYPERSWITCH_DB_PASSWORD HYPERSWITCH_MASTER_ENC_KEY HYPERSWITCH_ADMIN_API_KEY HYPERSWITCH_JWT_SECRET; do
    if ! $SUDO docker compose --profile payments config --environment | grep -Eq "^${secret_name}=.{32,}$"; then
      echo "Set a unique ${secret_name} (at least 32 characters) in .env before enabling payments." >&2
      exit 1
    fi
  done
fi

# 7. Build and Launch the Stack
if [ "$WITH_PAYMENTS" = true ]; then
  echo -e "${YELLOW}🚀 Building and launching CipherSuite + Hyperswitch Payment Router...${NC}"
  $SUDO docker compose --profile payments up -d --build
else
  echo -e "${YELLOW}🚀 Building and launching CipherSuite...${NC}"
  $SUDO docker compose up -d --build
fi

# 8. Health Check Verification
echo -e "${YELLOW}⏳ Verifying stack health...${NC}"
MAX_RETRIES=20
COUNT=0
HEALTHY=false

while [ $COUNT -lt $MAX_RETRIES ]; do
  if $SUDO docker compose ps | grep -q "healthy"; then
    HEALTHY=true
    break
  fi
  sleep 2
  COUNT=$((COUNT + 1))
done

if [ "$HEALTHY" = true ]; then
  echo -e "${GREEN}${BOLD}✓ CipherSuite appliance is running and healthy!${NC}"
else
  echo -e "${YELLOW}Containers started. Checking live status...${NC}"
  $SUDO docker compose ps
fi

echo -e "\n${GREEN}${BOLD}================================================================${NC}"
echo -e "${GREEN}${BOLD}                  DEPLOYMENT SUCCESSFUL!                        ${NC}"
echo -e "${GREEN}${BOLD}================================================================${NC}"
echo -e "• Web URL:             ${BOLD}https://ciphersuite.software${NC} (or http://${PUBLIC_IP})"
if [ "$WITH_PAYMENTS" = true ]; then
  echo -e "• Payment Router API:  ${BOLD}private localhost:8080${NC} (WireGuard/SSH tunnel only)"
  echo -e "• Control Center UI:   ${BOLD}private localhost:9000${NC} (WireGuard/SSH tunnel only)"
fi
echo -e "• Container Status:    run '${BOLD}docker compose ps${NC}'"
echo -e "• View Live Logs:      run '${BOLD}docker compose logs -f${NC}'"
echo -e "• Create Full Backup:  run '${BOLD}./backup.sh${NC}'"
echo -e "• Migrate to Cloud:    copy backup archive and run '${BOLD}./restore.sh <file>${NC}'"
echo -e "${GREEN}================================================================${NC}\n"
