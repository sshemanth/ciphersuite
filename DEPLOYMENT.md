# CipherSuite — Universal 1-Click Cloud Appliance & Migration Guide

CipherSuite is packaged as a **self-contained, vendor-agnostic cloud appliance**. You can deploy it to **any cloud provider** (Google Cloud, AWS, DigitalOcean, Hetzner, Oracle Cloud, Linode, or bare-metal VPS) with a single command and migrate across clouds in under 60 seconds with zero data loss and zero manual coding.

---

## Architecture of the Unified Package

```
                     Internet Traffic (Port 80 & 443)
                                    │
                                    ▼
                ┌───────────────────────────────────────┐
                │ Caddy Reverse Proxy (Auto Let's Encrypt)│
                └───────────────────┬───────────────────┘
                                    │ Internal Network
                                    ▼
                ┌───────────────────────────────────────┐
                │ CipherSuite Application Container     │
                │ (Node 22 + React 19 + Express API)    │
                └───────────────────┬───────────────────┘
                                    │ Persistent Volume
                                    ▼
                ┌───────────────────────────────────────┐
                │ SQLite WAL Database (data/bizsuite.db)│
                │ (Single portable file - 100% durable) │
                └───────────────────────────────────────┘
```

---

## 1. Deploying on ANY Fresh Server (1 Command)

On **any fresh Linux machine** (Ubuntu, Debian, Fedora, Amazon Linux):

```bash
# 1. Clone the repository
git clone https://github.com/sshemanth/CipherSuite.git
cd CipherSuite

# 2. Run the 1-click deployment script
./deploy.sh
```

### What `deploy.sh` does automatically:
1. Detects your OS and installs Docker & Docker Compose if not present.
2. Detects your server's Public IP address.
3. Initializes the SQLite database volume (`./data`).
4. Builds the production container (`ciphersuite:latest`).
5. Configures Caddy to automatically request and manage Let's Encrypt SSL certificates for your domain (`ciphersuite.software`).
6. Starts the stack and verifies health status at `http://127.0.0.1:3000/healthz`.

---

## 2. Moving / Migrating to Another Cloud in 60 Seconds

When you want to switch cloud providers (e.g., from Google Cloud to AWS, Hetzner, or DigitalOcean):

### Step 1: On your Current Server, create a backup
```bash
./backup.sh
```
This generates a single compressed archive (e.g. `backups/ciphersuite_backup_20261115_120000.tar.gz`) containing your entire database, customer inquiries, companies, and configuration.

### Step 2: Copy the backup to your New Server
```bash
scp backups/ciphersuite_backup_*.tar.gz user@<NEW_SERVER_IP>:~/
```

### Step 3: On the New Server, restore and launch
```bash
# Clone the repository
git clone https://github.com/sshemanth/CipherSuite.git
cd CipherSuite

# Restore your data and launch automatically
./restore.sh ~/ciphersuite_backup_*.tar.gz
```

### Step 4: Update your DNS
In your domain registrar (Namecheap, GoDaddy, Cloudflare), update the **`A` record** to your new server's IP address. Caddy will automatically issue the new SSL certificate within seconds!

---

## 3. Daily Operations & Commands

| Task | Command |
|---|---|
| **View Live Logs** | `docker compose logs -f` |
| **Check Container Health** | `docker compose ps` |
| **Restart Stack** | `docker compose restart` |
| **Update Code to Latest Version** | `git pull origin main && ./deploy.sh` |
| **Create Snapshot Backup** | `./backup.sh` |
| **Stop All Containers** | `docker compose down` |

---

## 4. Why This Architecture Eliminates Failures
* **No Host Dependencies:** Everything runs inside containerized environments (Node 22 Bookworm + Alpine Caddy). You will never suffer from missing host libraries, outdated Node versions, or broken apt packages.
* **Single-File Database (`data/bizsuite.db`):** Uses SQLite in WAL (Write-Ahead Logging) mode. It requires zero external database servers to manage, consumes less than 50 MB of RAM, and can be backed up or migrated simply by copying the file.
* **Zero-Touch HTTPS:** Caddy handles all ACME TLS handshakes automatically without needing Certbot cron jobs or manual renewals.

---

## 5. Future Hyperswitch Payments Activation

When you are ready to enable Hyperswitch payments router and control center dashboard in the future:

1. **Deploy with payments profile:**
   ```bash
   ./deploy.sh --with-payments
   ```
2. **Services enabled:**
   - CipherSuite App (`http://localhost:3000`)
   - Hyperswitch Router API (`http://localhost:8080`)
   - Hyperswitch Control Center Dashboard (`http://localhost:9000`)
   - Hyperswitch PostgreSQL (`5432`) & Redis (`6379`)
3. `./backup.sh` automatically detects running Hyperswitch PostgreSQL containers and includes full database dumps in the migration archive.
4. `./restore.sh` automatically detects the Hyperswitch dump and restores both CipherSuite and Hyperswitch databases seamlessly on the target server.

