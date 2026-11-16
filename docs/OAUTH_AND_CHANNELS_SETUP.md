# Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide

CipherSuite implements a **100% self-hosted, $0-middleware authentication, channel sync, and anti-spam architecture** using Node.js built-in `node:crypto`, `node:dns/promises`, and `node:sqlite`. No paid identity SaaS (Auth0, Clerk, WorkOS) or paid email validation APIs are required.

---

## 1. Cryptographic Token Vault (`ENCRYPTION_KEY`)

All third-party OAuth access and refresh tokens stored in `integration_connections` are encrypted at rest using **AES-256-GCM** with a unique 12-byte initialization vector (`iv`) and 16-byte authentication tag (`v1:<ivHex>:<authTagHex>:<cipherHex>`).

Generate a 32-byte key and add it to `.env`:

```bash
node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```

---

## 2. Google Cloud Console Setup (Google OAuth 2.0 PKCE + Gmail API + Cloud Pub/Sub)

### Step A: Configure OAuth Consent Screen & Credentials
1. Open the **Google Cloud Console** → **APIs & Services** → **OAuth consent screen**.
2. Select **External** (or **Internal** for Google Workspace orgs), fill in the app name (`CipherSuite Enterprise`), and add scopes:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`
3. Navigate to **Credentials** → **Create Credentials** → **OAuth client ID** (Web application).
4. Add your Authorized Redirect URI:
   - Local: `http://localhost:3000/api/auth/oauth/google/callback`
   - Production: `https://<your-domain>/api/auth/oauth/google/callback`
5. Copy the **Client ID** and **Client Secret** into `.env`:
   ```env
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/oauth/google/callback
   ```

### Step B: Enable Gmail API & Configure Cloud Pub/Sub Push (`users.watch`)
1. In **APIs & Services** → **Library**, enable **Gmail API** and **Cloud Pub/Sub API**.
2. Go to **Pub/Sub** → **Topics** → **Create Topic** (e.g. `projects/<project-id>/topics/ciphersuite-gmail-watch`).
3. Grant `gmail-api-push@system.gserviceaccount.com` the **Pub/Sub Publisher** role on that topic.
4. Create a **Push Subscription** pointing to:
   - `https://<your-domain>/api/webhooks/gmail`
5. Set `GOOGLE_PUBSUB_TOPIC` in `.env`. CipherSuite deduplicates every message by `external_message_id` and ignores automated/bulk emails (`Auto-Submitted`, `Precedence: bulk|junk|list`, `X-Spam-Flag: YES`).

---

## 3. Microsoft Entra ID Setup (OAuth 2.0 PKCE + Microsoft Graph Outlook Webhooks)

### Step A: Register Entra Application
1. Open the **Microsoft Entra admin center** (`https://entra.microsoft.com`) → **Identity** → **Applications** → **App registrations** → **New registration**.
2. Set **Supported account types** to *Accounts in any organizational directory and personal Microsoft accounts* (`common`) or your single tenant ID.
3. Add a **Web** Redirect URI:
   - `http://localhost:3000/api/auth/oauth/microsoft/callback`
4. Under **Certificates & secrets**, create a **New client secret** and copy its value.
5. Under **API permissions**, add **Microsoft Graph** delegated permissions:
   - `openid`, `email`, `profile`, `offline_access`
   - `User.Read`
   - `Mail.ReadWrite`
   - `Mail.Send`
6. Populate `.env`:
   ```env
   MICROSOFT_CLIENT_ID=...
   MICROSOFT_CLIENT_SECRET=...
   MICROSOFT_TENANT_ID=common
   MICROSOFT_REDIRECT_URI=http://localhost:3000/api/auth/oauth/microsoft/callback
   OUTLOOK_WEBHOOK_CLIENT_STATE=your-shared-client-state-secret
   ```

### Step B: Microsoft Graph `/me/messages` Webhook Subscription
- When Microsoft Graph creates a subscription against `POST /api/webhooks/outlook?validationToken=...`, CipherSuite immediately echoes the `validationToken` as `text/plain` (`200 OK`).
- On change notifications, CipherSuite verifies `clientState` using timing-safe comparison against the connection's `webhook_secret` / `OUTLOOK_WEBHOOK_CLIENT_STATE` and syncs messages into `communications`.

---

## 4. Meta Developer App Setup (WhatsApp Business Cloud API)

1. Open **Meta for Developers** (`https://developers.facebook.com/apps`) → **Create App** → **Business** → Add the **WhatsApp** product.
2. In **Business Settings** → **Users** → **System Users**, create an Admin System User, assign your WhatsApp Business Account, and generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management`.
3. Under **WhatsApp** → **Configuration** → **Webhook**:
   - **Callback URL**: `https://<your-domain>/api/webhooks/whatsapp`
   - **Verify token**: `ciphersuite-whatsapp-verify-token` (or your `WHATSAPP_VERIFY_TOKEN` in `.env`)
   - Subscribe to the `messages` webhook field.
4. Copy your **App Secret** from **App Settings** → **Basic** into `WHATSAPP_APP_SECRET`.
5. CipherSuite verifies every `POST /api/webhooks/whatsapp` request against the raw request body using `X-Hub-Signature-256` (`HMAC-SHA256`), normalizes E.164 phone numbers (`+46 8 501 2340` → `+4685012340`) to match CRM contacts, and deduplicates `wamid.*` message IDs.

---

## 5. WebAuthn Passkeys & Zero-Trust Email / Spam Guard

- **WebAuthn Passkeys (`FIDO2`)**:
  - Set `WEBAUTHN_RP_ID` (domain hostname without port, e.g. `localhost` or `ciphersuite.software`) and `WEBAUTHN_ORIGIN` (`http://localhost:3000` or `https://ciphersuite.software`).
  - Users can enroll and revoke passkeys in **GOVERNANCE → Integrations & Security → Passkeys & Linked Identity Providers**, and sign in with 1 click on the login screen.
- **4-Layer Email & Spam Guard**:
  - Configurable per-tenant under **GOVERNANCE → Integrations & Security → Spam & Domain Guard Rules** (`GET/PUT /api/spam-rules`).
  - Blocks 400+ disposable/burner email providers (including arbitrary subdomains), normalizes `+tag` aliases and Gmail dots into `canonical_email`, verifies live DNS MX records via `node:dns/promises` with a 15-minute TTL cache, and enforces hidden anti-bot honeypot fields.
