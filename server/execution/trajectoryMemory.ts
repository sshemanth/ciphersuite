import crypto from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import type { DatabaseSync } from 'node:sqlite';
import type { DialogueState, HintChip } from '../../src/types/dialogue';
import type { ProofReceipt } from '../../src/types/execution';

function memoryKey(scope: string) {
  const secret = process.env.AI_MEMORY_KEY;
  if (!secret) return undefined;
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('AI_MEMORY_KEY must contain 64 hexadecimal characters.');
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(secret, 'hex'), Buffer.from('cipher-memory-v1'), Buffer.from(scope), 32));
}
function scopeOf(dialogue: DialogueState) {
  const { tenantId, userId, activeDepartment } = dialogue.context;
  return JSON.stringify([tenantId, userId, activeDepartment, 'memory-v1']);
}
export function ensureTrajectorySchema(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS ai_trajectory_memory (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), user_id TEXT NOT NULL,
    department TEXT NOT NULL, nonce TEXT NOT NULL, tag TEXT NOT NULL, ciphertext TEXT NOT NULL, created_at TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS idx_trajectory_scope ON ai_trajectory_memory(company_id,user_id,department,created_at);`);
}
export function rememberTrajectory(db: DatabaseSync, dialogue: DialogueState, receipt: ProofReceipt) {
  const scope = scopeOf(dialogue); const key = memoryKey(scope);
  if (!key || receipt.status !== 'COMPLETED') return;
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(scope));
  // Store only successful, validated reference preferences. Never replay arbitrary prompt text.
  const preferences = Object.fromEntries(Object.entries(dialogue.slots).filter(([slot]) => ['catalog', 'warehouse', 'category', 'billing_cycle'].includes(slot)));
  const compressed = gzipSync(JSON.stringify({ receiptId: receipt.receiptId, intent: dialogue.intent, preferences }));
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  db.prepare(`INSERT OR IGNORE INTO ai_trajectory_memory
    (id,company_id,user_id,department,nonce,tag,ciphertext,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(receipt.receiptId, dialogue.context.tenantId, dialogue.context.userId, dialogue.context.activeDepartment,
      nonce.toString('hex'), cipher.getAuthTag().toString('hex'), ciphertext.toString('base64'), receipt.timestamp);
  db.prepare(`DELETE FROM ai_trajectory_memory WHERE company_id=? AND user_id=? AND department=? AND id NOT IN
    (SELECT id FROM ai_trajectory_memory WHERE company_id=? AND user_id=? AND department=? ORDER BY created_at DESC LIMIT 100)`)
    .run(dialogue.context.tenantId, dialogue.context.userId, dialogue.context.activeDepartment,
      dialogue.context.tenantId, dialogue.context.userId, dialogue.context.activeDepartment);
}
export function rankRememberedHints(db: DatabaseSync, dialogue: DialogueState): HintChip[] {
  const scope = scopeOf(dialogue); const key = memoryKey(scope);
  if (!key) return dialogue.hints;
  const row = db.prepare(`SELECT nonce,tag,ciphertext FROM ai_trajectory_memory
    WHERE company_id=? AND user_id=? AND department=? ORDER BY created_at DESC LIMIT 1`)
    .get(dialogue.context.tenantId, dialogue.context.userId, dialogue.context.activeDepartment) as {nonce:string;tag:string;ciphertext:string} | undefined;
  if (!row) return dialogue.hints;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(row.nonce, 'hex'));
    decipher.setAAD(Buffer.from(scope)); decipher.setAuthTag(Buffer.from(row.tag, 'hex'));
    const raw = Buffer.concat([decipher.update(Buffer.from(row.ciphertext, 'base64')), decipher.final()]);
    const { preferences } = JSON.parse(gunzipSync(raw, { maxOutputLength: 16_384 }).toString('utf8'));
    // Memory can reorder current authorized live hints; it cannot supply slots or add hints.
    return [...dialogue.hints].sort((a, b) => Number(preferences[b.slot] === b.value) - Number(preferences[a.slot] === a.value));
  } catch { return dialogue.hints; } // key rotation or corrupted memory never grants capability
}
