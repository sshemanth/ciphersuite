// Offline provisioning for SSO-only installations. Input contains identity metadata, not passwords.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { ALL_MODULE_KEYS } from '../src/config/moduleRegistry';
import { createId, hashPassword, openDatabase } from '../server/db';
const input = JSON.parse(fs.readFileSync(process.argv[2] || '', 'utf8'));
for (const field of ['companyName', 'fullName', 'email', 'issuer', 'subject']) {
  if (typeof input[field] !== 'string' || !input[field].trim() || input[field].length > 255) {
    throw new Error(`Invalid ${field}`);
  }
}
if (new URL(input.issuer).protocol !== 'https:') throw new Error('HTTPS issuer required');
const db = openDatabase();
const companyId = createId('comp');
const userId = createId('usr');
const now = new Date().toISOString();
try {
  db.exec('BEGIN IMMEDIATE');
  db.prepare('INSERT INTO companies (id, name, slug, industry, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(companyId, input.companyName.trim(), companyId, 'Business', now);
  db.prepare(`INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at)
    VALUES (?, ?, ?, ?, ?, 'admin', ?, ?)`)
    .run(userId, companyId, input.email.trim().toLowerCase(), hashPassword(crypto.randomBytes(64).toString('hex')),
      input.fullName.trim(), JSON.stringify(ALL_MODULE_KEYS), now);
  db.prepare('INSERT INTO external_identities (issuer, subject, user_id) VALUES (?, ?, ?)')
    .run(input.issuer, input.subject, userId);
  db.exec('COMMIT');
  console.log(JSON.stringify({ companyId, userId }));
} catch (err) { db.exec('ROLLBACK'); throw err; } finally { db.close(); }
