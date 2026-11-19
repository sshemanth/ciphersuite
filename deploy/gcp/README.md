# GCP single-VM production deployment

This is the shortest path from the repository to a hardened public instance. It uses free/open-source software and a single Compute Engine VM with Cloudflare in front.

## 1. Provision

Prerequisites: `gcloud` authenticated with owner/editor on the project, Terraform >= 1.5, a Cloudflare account, and an image in a registry the VM can pull.

```bash
cd deploy/gcp/terraform
terraform init
# Terraform uses ADC; pin it to the gcloud identity if ADC is stale.
export GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)"
terraform apply -var-file=terraform.tfvars
```

The checked-in `terraform.tfvars` targets `project-a7d546a3-d035-498d-8d8`, `australia-southeast1-a`, `n2-standard-8`, `ciphersuite.software`, and IAP admin `user:contact@ciphersuite.software`. Adjust it if the project changes. This creates a **new** `ciphersuite-prod` VM; it does not modify the existing instance.

Terraform creates: a shielded VM, static IP, VPC/subnet, firewall allowing 80/443 only from Cloudflare and 22 only from IAP, a private GCS backup bucket with versioning, secret containers, daily disk snapshots, and a least-privilege VM service account.

## 2. DNS and edge

In Cloudflare:

1. Create **proxied** `A` records for `dealx.ciphersuite.software`, plus the legacy `ciphersuite.software` and `www.ciphersuite.software`, pointing at the Terraform `external_ip`.
2. SSL/TLS mode: **Full (strict)**; enable **Always Use HTTPS**, minimum TLS 1.2.
3. Free WAF managed rules and Bot Fight Mode on.
4. Keep the origin IP private; do not create grey-cloud DNS records for it.

Caddy obtains a certificate with HTTP-01 through Cloudflare, so port 80 must remain open to Cloudflare ranges only.

## 3. Secrets

Terraform creates empty Secret Manager secrets named `ciphersuite-<name>`. Add versions, for example:

```bash
printf '%s' "$VALUE" | gcloud secrets versions add ciphersuite-resend-api-key --data-file=-
```

Required for a public launch:

- `ciphersuite-resend-api-key` **or** `ciphersuite-brevo-api-key`, plus `EMAIL_FROM`.
- `ciphersuite-platform-signing-key` (32+ random bytes).
- `ciphersuite-invoice-signing-key` and `ciphersuite-invoice-signing-cert` (PEM; the render script base64-encodes them).
- `ciphersuite-gmail-webhook-secret` if Gmail ingestion is enabled.
- `ciphersuite-encryption-key`, `ciphersuite-ai-seal-secret`.
- `ciphersuite-hyperswitch-api-key` for portal payments.
- OAuth/SSO secrets if those providers are enabled.

## 4. First boot

```bash
gcloud compute ssh ciphersuite-prod --zone australia-southeast1-a --tunnel-through-iap
sudo mkdir -p /opt/ciphersuite
sudo chown "$USER": /opt/ciphersuite
```

From your workstation, copy the deployment bundle (or clone the repository on the VM):

```bash
gcloud compute scp --recurse deploy/gcp/* \
  ciphersuite-prod:/opt/ciphersuite --zone australia-southeast1-a --tunnel-through-iap
```

On the VM, harden the host and prepare directories:

```bash
cd /opt/ciphersuite
sudo mkdir -p secrets
sudo chown -R "$USER": secrets data
sudo PROJECT_ID=project-a7d546a3-d035-498d-8d8 bash scripts/harden-host.sh
```

Build the production environment file **on your workstation** where `gcloud` is authenticated:

```bash
PROJECT_ID=project-a7d546a3-d035-498d-8d8 DOMAIN=ciphersuite.software \
  ACME_EMAIL=contact@ciphersuite.software \
  BACKUP_BUCKET=project-a7d546a3-d035-498d-8d8-ciphersuite-backups \
  APP_IMAGE=ghcr.io/sshemanth/ciphersuite:main \
  bash deploy/gcp/scripts/render-env.sh

gcloud compute scp deploy/gcp/.env.production \
  ciphersuite-prod:/opt/ciphersuite/.env.production \
  --zone australia-southeast1-a --tunnel-through-iap
gcloud compute scp deploy/gcp/secrets/platform-signing-key \
  ciphersuite-prod:/opt/ciphersuite/secrets/platform-signing-key \
  --zone australia-southeast1-a --tunnel-through-iap
```

Back on the VM:

```bash
cd /opt/ciphersuite
chmod 600 .env.production secrets/platform-signing-key

# If the image is private:
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u sshemanth --password-stdin

bash scripts/deploy.sh
```

Verify:

```bash
curl -fsS https://dealx.ciphersuite.software/healthz
```

## 4b. Existing users before enabling verification

`render-env.sh` sets `REQUIRE_EMAIL_VERIFICATION=1`. If the database already has real users, either keep it `0` until each user verifies, or explicitly trust the current population:

```bash
sqlite3 /opt/ciphersuite/data/bizsuite.db \
  "UPDATE users SET email_verified_at = created_at WHERE email_verified_at = '';"
```

Do not run that backfill after a public signup has opened; new accounts must verify normally.

## 4c. Migrating the existing VM

Terraform creates a **new** `ciphersuite-prod` instance. To cut over from the current VM:

1. Deploy the new stack and confirm `https://<new-ip>/healthz` with a hosts-file override.
2. Stop the old app (or put it in maintenance) so no writes occur.
3. Copy `bizsuite.db`, `bizsuite.db-wal`, and `bizsuite.db-shm` from the old VM to `/opt/ciphersuite/data/` on the new VM.
4. Start the new stack, sign in as a test tenant, and verify an invoice and the audit chain.
5. Switch the Cloudflare DNS record to the new static IP.
6. Keep the old VM stopped for rollback; never run two writers against the same copied SQLite files.

If you must reuse the existing VM instead, skip Terraform and manually grant its service account the same roles (GCS object admin on the backup bucket, Secret Manager accessor, logging/monitoring writer), attach the same firewall tags, then run `harden-host.sh`, `render-env.sh`, and `deploy.sh`.

## 5. Operating

- **Deploy an update:** CI publishes an immutable image; run `scripts/deploy.sh` on the VM.
- **Verify backups monthly:** `BACKUP_BUCKET=... bash scripts/verify-backup.sh`, then verify proof-ledger integrity on the restored database (`node scripts/verify-proof.mjs`).
- **Restore:** `BACKUP_BUCKET=... bash scripts/restore.sh --yes` (destructive; the previous DB is kept).
- **Logs:** `docker compose -f docker-compose.prod.yml logs -f app`.
- **Disk snapshots:** daily at 03:00 UTC, retained 14 days.
- **Host intrusion protection:** `scripts/harden-host.sh` configures `ufw`, `DOCKER-USER` iptables rules, `fail2ban` (`[sshd]` and `[ciphersuite-caddy-auth]`), `auditd`, and CrowdSec when available in apt.
- **Uptime monitoring:** Use Google Cloud Uptime Checks or self-hosted open-source Uptime Kuma polling `https://dealx.ciphersuite.software/healthz` every 60 seconds and alerting on non-200 status or TLS expiry.
- **Break-glass access:** Follow [docs/operations/BREAK-GLASS.md](../../docs/operations/BREAK-GLASS.md) for time-bounded emergency operations and post-incident rotation.
- **Host changes:** re-run `scripts/harden-host.sh`.

## 6. Launch checklist

Before inviting real tenants:

- `REQUIRE_EMAIL_VERIFICATION=1`, test signup → verify → login → reset.
- Add Cloudflare WAF/rate rules and a health-check monitor.
- Configure GCP uptime check and log-based alerts.
- Run the OWASP ZAP baseline and an independent pen test.
- Publish Terms, Privacy, DPA, subprocessor list, and `/.well-known/security.txt`.
- Test restore from GCS on a clean directory.
- Rotate every secret that ever appeared in a chat, shell history, or repository.

## Notes

- This is a single-node design. SQLite + Litestream is excellent for a pilot and early revenue, but plan a Postgres migration before multi-region or high-write scale.
- Docker publishes ports through its own iptables chains, so `harden-host.sh` adds `DOCKER-USER` rules; UFW alone is not sufficient.
- Do not put long-lived GCP service-account keys on the VM or in GitHub. Use the attached service account locally and Workload Identity Federation for CI.
