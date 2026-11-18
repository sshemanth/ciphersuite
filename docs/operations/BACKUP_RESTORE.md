# Backup and restore

The production database is a single SQLite file. Litestream streams WAL pages to GCS every 10 seconds; the bucket has versioning and a 30-day lifecycle. A daily disk snapshot provides a second, independent recovery path.

## Targets

- RPO: ~10 seconds for Litestream; 24 hours for the disk snapshot.
- RTO: under 30 minutes on the same VM; longer if the VM must be rebuilt.

## Verify the replica (monthly)

```bash
cd /opt/ciphersuite
BACKUP_BUCKET=your-bucket bash scripts/verify-backup.sh
```

The script restores to a scratch directory, runs `PRAGMA integrity_check`, and prints table counts. A passing script does not prove the application works; do a restore rehearsal too.

## Restore rehearsal (quarterly, on a copy)

1. Provision a throwaway VM or a scratch directory.
2. Restore the latest replica with `scripts/restore.sh --yes` (or `litestream restore` into a scratch path).
3. Start the stack against the copy with a different `PUBLIC_ORIGIN` and no DNS.
4. Sign in as a test tenant, open an invoice, and confirm the audit chain verifies.
5. Record the elapsed time and any manual steps.

## Real restore

```bash
cd /opt/ciphersuite
BACKUP_BUCKET=your-bucket bash scripts/restore.sh --yes
```

The script stops the app and Litestream, keeps the previous database as `data/bizsuite.db.pre-restore-<timestamp>`, restores, checks integrity, and starts the stack.

## Failure modes

- **GCS unreachable:** the app keeps running; Litestream retries. Alert on replica lag.
- **Corrupt database:** stop writes immediately, take a copy of the corrupt file, restore from Litestream, and verify the audit chain for the affected period.
- **Lost VM:** rebuild with Terraform, attach the static IP, restore from GCS, and rotate secrets if the disk was exposed.
- **Accidental tenant deletion:** restore to a scratch path and extract rows; do not overwrite the live database for a single-tenant recovery unless the incident owner approves.
