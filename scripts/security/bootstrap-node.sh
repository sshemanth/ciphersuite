#!/usr/bin/env bash
# Run on a NEW Ubuntu staging VM through the provider console, never over public SSH.
set -euo pipefail
: "${K3S_VERSION:?Set a reviewed K3s release, for example vX.Y.Z+k3sN}"
: "${K3S_SHA256:?Set independently reviewed upstream k3s binary SHA-256}"
: "${WIREGUARD_ADDRESS:?Set this node overlay address, for example 10.200.0.1/24}"
: "${OPERATOR_PUBLIC_KEY:?Supply the operator WireGuard public key}"
[ "$(id -u)" = 0 ] || { echo 'Run as root on the new VM.' >&2; exit 1; }
apt-get update
apt-get install -y wireguard curl ca-certificates
install -d -m 700 /etc/wireguard /etc/rancher/k3s
umask 077
if [ ! -f /etc/wireguard/node.key ]; then wg genkey > /etc/wireguard/node.key; fi
{
  printf '[Interface]\nAddress = %s\nListenPort = 51820\nPrivateKey = ' "$WIREGUARD_ADDRESS"
  cat /etc/wireguard/node.key
  printf '\n[Peer]\nPublicKey = %s\nAllowedIPs = 10.200.0.2/32\n' "$OPERATOR_PUBLIC_KEY"
} > /etc/wireguard/wg0.conf
systemctl enable --now wg-quick@wg0
# Pin binary and checksum; no curl-pipe-shell and no cloud metadata secrets.
curl --fail --location --proto '=https' --tlsv1.2 \
  "https://github.com/k3s-io/k3s/releases/download/${K3S_VERSION}/k3s" -o /tmp/k3s
printf '%s  /tmp/k3s\n' "$K3S_SHA256" | sha256sum --check -
install -m 755 /tmp/k3s /usr/local/bin/k3s
cat > /etc/rancher/k3s/config.yaml <<'CONFIG'
write-kubeconfig-mode: '0600'
secrets-encryption: true
flannel-backend: wireguard-native
disable:
  - traefik
  - servicelb
tls-san:
  - 10.200.0.1
CONFIG
cat > /etc/systemd/system/k3s.service <<'UNIT'
[Unit]
Description=CipherSuite Kubernetes
After=network-online.target wg-quick@wg0.service
Wants=network-online.target
Requires=wg-quick@wg0.service
[Service]
Type=notify
ExecStart=/usr/local/bin/k3s server
Restart=on-failure
RestartSec=5
KillMode=process
Delegate=yes
LimitNOFILE=1048576
TasksMax=infinity
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now k3s
# Output only public material; private key and kubeconfig remain on the node.
wg pubkey < /etc/wireguard/node.key
