// Consistent SQLite snapshot encrypted for an offline age recipient. Never copies a live WAL file.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const recipient = process.env.BACKUP_AGE_RECIPIENT;
const source = process.env.DATABASE_PATH;
const destination = process.argv[2];
if (!recipient?.startsWith('age1') || !source || !destination?.endsWith('.age')) {
  throw new Error('Set DATABASE_PATH, BACKUP_AGE_RECIPIENT; pass a new output.age path.');
}
if (fs.existsSync(destination)) throw new Error('Refusing to overwrite backup');
if (!fs.existsSync(source)) throw new Error('Source database does not exist');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ciphersuite-backup-'));
const snapshot = path.join(work, 'snapshot.db');
try {
  const db = new DatabaseSync(source);
  try { db.prepare('VACUUM INTO ?').run(snapshot); } finally { db.close(); }
  fs.chmodSync(snapshot, 0o600);
  const check = new DatabaseSync(snapshot, { readOnly: true });
  try {
    if (check.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') throw new Error('Snapshot integrity check failed');
  } finally { check.close(); }
  execFileSync('age', ['--encrypt', '--recipient', recipient, '--output', destination, snapshot], { stdio: 'inherit' });
  fs.chmodSync(destination, 0o600);
  console.log('Encrypted consistent SQLite backup created. Test restoration before relying on it.');
} finally { fs.rmSync(work, { recursive: true, force: true }); }
