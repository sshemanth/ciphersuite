#!/usr/bin/env bash
# Re-runnable host hardening for the single-VM deployment. Run as root.
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "run as root" >&2
  exit 1
fi

CLOUDFLARE_V4=(
  173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22
  141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20
  197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13
  104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
)
IAP_V4="35.235.240.0/20"

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg ufw fail2ban unattended-upgrades apt-listchanges \
  auditd needrestart sqlite3

# Automatic security updates.
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF

# A small swap file keeps image builds and SQLite checkpoints from OOMing on e2-small.
if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

# Docker daemon hardening and bounded logs.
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

# Google Cloud Ops Agent collects Docker stdout so log-based alerts work.
if ! systemctl list-unit-files 2>/dev/null | grep -q '^google-cloud-ops-agent'; then
  curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
  bash add-google-cloud-ops-agent-repo.sh --also-install
fi
install -d -m 0755 /etc/google-cloud-ops-agent
cat >/etc/google-cloud-ops-agent/config.yaml <<'EOF'
logging:
  receivers:
    docker:
      type: files
      include_paths:
        - /var/lib/docker/containers/*/*-json.log
  service:
    pipelines:
      default_pipeline:
        receivers: [docker]
EOF
systemctl restart google-cloud-ops-agent

# Kernel hardening.
cat >/etc/sysctl.d/99-ciphersuite-hardening.conf <<'EOF'
kernel.dmesg_restrict = 1
kernel.kptr_restrict = 2
kernel.yama.ptrace_scope = 1
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
fs.suid_dumpable = 0
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.tcp_syncookies = 1
net.ipv6.conf.all.accept_redirects = 0
EOF
sysctl --system

# UFW for host-level services (SSH only through IAP).
ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
ufw allow from "${IAP_V4}" to any port 22 proto tcp
for cidr in "${CLOUDFLARE_V4[@]}"; do
  ufw allow from "${cidr}" to any port 80 proto tcp
  ufw allow from "${cidr}" to any port 443 proto tcp
done
# Docker needs forwarded traffic for container egress; UFW's default DROP
# policy would break package installs and provider calls inside containers.
sed -i 's/^DEFAULT_FORWARD_POLICY=.*/DEFAULT_FORWARD_POLICY="ACCEPT"/' /etc/default/ufw
ufw reload >/dev/null

ufw --force enable

# Docker publishes ports through its own iptables chains and bypasses UFW.
# Apply the DOCKER-USER policy after every Docker start (ufw conflicts with
# iptables-persistent on Ubuntu 24.04, so use a small systemd unit instead).
install -m 0755 /dev/stdin /usr/local/sbin/ciphersuite-docker-firewall <<'SCRIPT'
#!/bin/sh
set -eu
iptables -F DOCKER-USER || true
iptables -A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for cidr in __CLOUDFLARE_RANGES__; do
  iptables -A DOCKER-USER -p tcp -m multiport --dports 80,443 -s "$cidr" -j RETURN
done
iptables -A DOCKER-USER -p tcp -m multiport --dports 80,443 -j DROP
SCRIPT
sed -i "s|__CLOUDFLARE_RANGES__|${CLOUDFLARE_V4[*]}|" /usr/local/sbin/ciphersuite-docker-firewall

cat >/etc/systemd/system/ciphersuite-docker-firewall.service <<'EOF'
[Unit]
Description=Restrict Docker-published HTTP(S) to Cloudflare
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/ciphersuite-docker-firewall
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now ciphersuite-docker-firewall.service

# SSH: no passwords, no root login (OS Login/IAP is the supported path).
cat >/etc/ssh/sshd_config.d/99-ciphersuite.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
X11Forwarding no
AllowAgentForwarding no
MaxAuthTries 3
ClientAliveInterval 300
ClientAliveCountMax 2
EOF
sshd -t && systemctl reload ssh || systemctl reload sshd

# Fail2ban for SSH and HTTP brute-force / scanner containment.
cat >/etc/fail2ban/filter.d/ciphersuite-caddy-auth.conf <<'EOF'
[Definition]
failregex = ^.*"remote_ip":"<HOST>".*"status":(?:401|403|429).*$
ignoreregex =
EOF

cat >/etc/fail2ban/jail.d/ciphersuite.local <<'EOF'
[sshd]
enabled = true
maxretry = 5
findtime = 10m
bantime = 1h

[ciphersuite-caddy-auth]
enabled = true
filter = ciphersuite-caddy-auth
port = http,https
logpath = /var/lib/docker/containers/*/*-json.log
maxretry = 20
findtime = 5m
bantime = 30m
EOF
systemctl enable --now fail2ban

# CrowdSec free/open-source collaborative intrusion detection engine (optional package repository).
if apt-cache show crowdsec >/dev/null 2>&1; then
  apt-get install -y --no-install-recommends crowdsec || true
  if apt-cache show crowdsec-firewall-bouncer-iptables >/dev/null 2>&1; then
    apt-get install -y --no-install-recommends crowdsec-firewall-bouncer-iptables || true
  fi
  systemctl enable --now crowdsec || true
elif command -v cscli >/dev/null 2>&1; then
  systemctl enable --now crowdsec || true
else
  echo "CrowdSec package not in default apt cache; add packagecloud.io/crowdsec/crowdsec repo to enable CrowdSec bouncer."
fi

systemctl enable --now auditd || true

echo "Host hardening applied. Reboot is recommended after the first run."
