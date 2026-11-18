# Key rotation

Rotate on a schedule and immediately after any suspected exposure. Keep the previous value available only long enough to drain sessions or verify a rollback.

## Inventory

| Secret | Use | Rotation effect |
|---|---|---|
| `PLATFORM_SIGNING_KEY_FILE` | HS256 principal tokens and gateway HMAC | Existing short-lived tokens fail; workflows may need a retry |
| `INVOICE_SIGNING_KEY` / `_CERT` | Invoice signatures | Keep the old public cert to verify historical invoices |
| `ENCRYPTION_KEY` | Integration token vault | Re-encrypt requires a migration; do not rotate blindly |
| `AI_SEAL_SECRET` | AI receipt sealing | Old receipts may not verify; preserve a key version |
| `SSO_GATEWAY_SECRET` | Gateway identity header | Update the gateway and app together |
| `GMAIL_WEBHOOK_SECRET` | Pub/Sub producer auth | Update the push URL and app together |
| OAuth client secrets | Google/Microsoft login | Update the provider console and app together |
| `HYPERSWITCH_API_KEY` | Payments | Old calls fail until the provider issues a new key |
| `RESEND_API_KEY` / `BREVO_API_KEY` | Email | Old key can be revoked after the new one is live |

## Procedure

1. Generate a new value with a CSPRNG (`openssl rand -base64 48`).
2. Add a new Secret Manager version; do not delete the old version yet.
3. Deploy the new version to staging; run the auth, invoice, webhook, and payment regression tests.
4. Deploy to production during a low-traffic window.
5. Verify logs for authentication failures, webhook rejections, and payment errors.
6. Revoke the old provider key after the drain window.
7. Record the rotation date and owner in the operations log.

## Invoice signing keys

Publishing a new key invalidates the trust chain for new invoices unless verifiers know both keys. Keep the previous public key available and document the rotation date in the invoice audit chain. Never rotate by deleting the old private key before a backup and a verification test.

## Break-glass

Store one sealed emergency copy of the platform and encryption keys offline (for example an age-encrypted file on removable media). Record access. Do not store it in the repository or a chat.
