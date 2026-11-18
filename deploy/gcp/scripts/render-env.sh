#!/usr/bin/env bash
# Build .env.production and the platform key file from GCP Secret Manager.
# Run on the VM (or locally, then copy) after `terraform apply`.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${PROJECT_ID:?set PROJECT_ID}"
: "${DOMAIN:?set DOMAIN}"
: "${ACME_EMAIL:?set ACME_EMAIL}"
BACKUP_BUCKET="${BACKUP_BUCKET:?set BACKUP_BUCKET}"
APP_IMAGE="${APP_IMAGE:-ghcr.io/OWNER/ciphersuite:main}"

secret() {
  gcloud secrets versions access latest --project "${PROJECT_ID}" --secret "ciphersuite-${1}" 2>/dev/null || true
}

umask 077
mkdir -p secrets

PLATFORM_KEY="$(secret platform-signing-key)"
if [[ -n "${PLATFORM_KEY}" ]]; then
  printf '%s' "${PLATFORM_KEY}" > secrets/platform-signing-key
  chmod 600 secrets/platform-signing-key
fi

b64() { printf '%s' "$1" | base64 | tr -d '\n'; }

{
  echo "NODE_ENV=production"
  echo "DOMAIN=${DOMAIN}"
  echo "ACME_EMAIL=${ACME_EMAIL}"
  echo "PUBLIC_ORIGIN=https://${DOMAIN}"
  echo "APP_IMAGE=${APP_IMAGE}"
  echo "BACKUP_BUCKET=${BACKUP_BUCKET}"
  echo "BACKUP_PREFIX=ciphersuite/bizsuite.db"
  echo "EMAIL_FROM=${EMAIL_FROM:-CipherSuite <no-reply@${DOMAIN}>}"
  if [[ -n "${ALLOW_MISSING_EMAIL:-}" ]]; then
    echo "REQUIRE_EMAIL_VERIFICATION=0"
  else
    echo "REQUIRE_EMAIL_VERIFICATION=1"
  fi
  echo "CSP_STRICT=1"
  echo "TRUST_PROXY=1"
  echo "DISABLE_PASSWORD_LOGIN=${DISABLE_PASSWORD_LOGIN:-0}"
  if [[ -n "${SIGNUP_INVITE_CODE:-}" ]]; then echo "SIGNUP_INVITE_CODE=${SIGNUP_INVITE_CODE}"; fi
  echo "PLATFORM_SIGNING_KEY_FILE=/run/secrets/platform-signing-key"

  for name in resend-api-key brevo-api-key gmail-webhook-secret hyperswitch-api-key \
    sso-gateway-secret google-client-secret microsoft-client-secret outlook-webhook-client-state \
    encryption-key ai-seal-secret; do
    value="$(secret "${name}")"
    [[ -z "${value}" ]] && continue
    key="$(echo "${name}" | tr '[:lower:]-' '[:upper:]_')"
    printf '%s="%s"\n' "${key}" "${value//\"/\\\"}"
  done

  private_key="$(secret invoice-signing-key)"
  cert="$(secret invoice-signing-cert)"
  [[ -n "${private_key}" ]] && echo "INVOICE_SIGNING_KEY=$(b64 "${private_key}")"
  [[ -n "${cert}" ]] && echo "INVOICE_SIGNING_CERT=$(b64 "${cert}")"

  for name in GOOGLE_CLIENT_ID MICROSOFT_CLIENT_ID MICROSOFT_TENANT_ID OIDC_ISSUER AI_REQUIRE_SKILLSPECTOR; do
    if [[ -n "${!name:-}" ]]; then echo "${name}=${!name}"; fi
  done
} > .env.production

chmod 600 .env.production

missing=()
if [[ -z "${ALLOW_MISSING_EMAIL:-}" ]]; then
  grep -Eq '^(RESEND_API_KEY|BREVO_API_KEY)="?.+"?$' .env.production || missing+=("email provider key (ciphersuite-resend-api-key or ciphersuite-brevo-api-key)")
fi
grep -Eq '^INVOICE_SIGNING_KEY="?.+"?$' .env.production || missing+=("ciphersuite-invoice-signing-key")
grep -Eq '^INVOICE_SIGNING_CERT="?.+"?$' .env.production || missing+=("ciphersuite-invoice-signing-cert")
[[ -s secrets/platform-signing-key ]] || missing+=("ciphersuite-platform-signing-key")

if ((${#missing[@]})); then
  echo "missing required secrets:" >&2
  printf '  - %s\n' "${missing[@]}" >&2
  echo "add versions in Secret Manager and re-run this script" >&2
  exit 1
fi

echo "wrote .env.production and secrets/platform-signing-key"
