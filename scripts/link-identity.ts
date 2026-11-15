// Local administrative operation. Run on the destination data volume only after backup.
import { openDatabase } from '../server/db';
const [issuer, subject, userId] = process.argv.slice(2);
if (!issuer || new URL(issuer).protocol !== 'https:' || !subject || !userId) {
  throw new Error('Usage: node --import tsx scripts/link-identity.ts HTTPS_ISSUER SUBJECT EXISTING_USER_ID');
}
const db = openDatabase();
try {
  const user = db.prepare('SELECT id, company_id FROM users WHERE id = ?').get(userId);
  if (!user || ['comp-meridian', 'comp-nordic'].includes(String(user.company_id))) {
    throw new Error('An existing non-demo company member is required.');
  }
  db.prepare('INSERT INTO external_identities (issuer, subject, user_id) VALUES (?, ?, ?)')
    .run(issuer, subject, userId);
  console.log('Identity linked to existing company membership.');
} finally { db.close(); }
