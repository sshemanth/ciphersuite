// Offline restore into a NEW path only. Stop the source/destination writer before cutover.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [archive, destination] = process.argv.slice(2);
const identity = process.env.BACKUP_AGE_IDENTITY_FILE;
if (!archive || !destination || !identity) throw new Error('Set BACKUP_AGE_IDENTITY_FILE; pass backup.age NEW_DATABASE_PATH');
if (fs.existsSync(destination) || fs.existsSync(`${destination}-wal`)) throw new Error('Refusing to replace an existing database');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ciphersuite-restore-'));
try {
  const restored = path.join(work, 'restore.db');
  execFileSync('age', ['--decrypt', '--identity', identity, '--output', restored, archive], { stdio: 'inherit' });
  const db = new DatabaseSync(restored);
  try {
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') throw new Error('Invalid backup');
    if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Foreign key integrity failed');
    // A moved/restored database must not reactivate old sessions.
    db.exec('DELETE FROM sessions;');
  } finally { db.close(); }
  fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
  fs.copyFileSync(restored, destination, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(destination, 0o600);
  console.log('Database restored to a new path; previous sessions revoked. No services were started.');
} finally { fs.rmSync(work, { recursive: true, force: true }); }
