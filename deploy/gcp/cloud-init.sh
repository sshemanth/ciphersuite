#!/usr/bin/env bash
# First-boot configuration. No secrets are embedded here.
set -euxo pipefail

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg ufw fail2ban unattended-upgrades apt-listchanges \
  auditd needrestart sqlite3 docker.io docker-compose-v2

systemctl enable --now docker
systemctl enable --now fail2ban
systemctl enable --now auditd || true

install -d -m 0755 /etc/docker
cat >/etc/docker/daemon.json <<'EOF'
{
  "no-new-privileges": true,
  "live-restore": true,
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "userland-proxy": false
}
EOF
systemctl restart docker

cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF

install -d -m 0755 /opt/ciphersuite
install -d -m 0750 /opt/ciphersuite/data
chown -R 1000:1000 /opt/ciphersuite/data

# Replace this marker with the release bundle/checkout before first deploy.
echo "ciphersuite bootstrap complete $(date -u +%FT%TZ)" > /opt/ciphersuite/BOOTSTRAP
