import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function canonicalJson(obj) {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj === 'boolean') return obj ? 'true' : 'false';
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) return 'null';
    if (Object.is(obj, -0)) return '0';
    return JSON.stringify(obj);
  }
  if (typeof obj === 'string') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map((item) => canonicalJson(item)).join(',')}]`;
  const record = obj;
  const keys = Object.keys(record).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const parts = [];
  for (const key of keys) {
    const val = record[key];
    if (val !== undefined && typeof val !== 'function' && typeof val !== 'symbol') {
      parts.push(`${JSON.stringify(key)}:${canonicalJson(val)}`);
    }
  }
  return `{${parts.join(',')}}`;
}

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const GENESIS = '0'.repeat(64);
const now = '2026-11-18T08:00:00.000Z';
const companyId = 'comp-demo';
const commitmentId = 'cmt-demo-1';
const evidenceId = 'evd-demo-1';
const eventId = 'evt-demo-1';
const checkpointId = 'chk-demo-1';
const keyId = 'tkey-demo';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const commitment = {
  id: commitmentId,
  company_id: companyId,
  title: 'Change order CO-014 approved before pay application',
  promise_statement: 'The owner approved CO-014 before the November pay application closed.',
  promised_by_user_id: 'usr-demo',
  promised_by_name: 'Demo Contractor',
  promised_to_name: 'Helios Owner',
  promised_to_email: 'owner@example.test',
  owner_user_id: 'usr-demo',
  owner_name: 'Demo Contractor',
  due_date: '2026-11-15',
  status: 'kept',
  account_name: 'Helios Owner',
  contact_id: null,
  deal_id: null,
  project_id: 'prj-demo-1',
  task_id: null,
  invoice_id: null,
  ticket_id: null,
  ai_execution_id: null,
  waived_reason: '',
  disputed_reason: '',
  latest_event_id: eventId,
  latest_event_hash: '',
  encrypted_payload: '',
  updated_at: now,
  created_at: now,
};

const artifact = 'Signed change order CO-014, approved 2026-11-14, attached to pay application 11.';
const evidence = {
  id: evidenceId,
  company_id: companyId,
  commitment_id: commitmentId,
  evidence_type: 'approval',
  title: 'Signed change order CO-014',
  summary: artifact,
  source_table: 'commitments',
  source_record_id: commitmentId,
  content_hash: sha256(artifact),
  recorded_by_user_id: 'usr-demo',
  recorded_by_name: 'Demo Contractor',
  proof_event_id: eventId,
  created_at: now,
};

const stateHash = sha256(canonicalJson({
  id: commitment.id,
  company_id: commitment.company_id,
  title: commitment.title,
  promise_statement: commitment.promise_statement,
  promised_by_user_id: commitment.promised_by_user_id,
  promised_by_name: commitment.promised_by_name,
  promised_to_name: commitment.promised_to_name,
  promised_to_email: commitment.promised_to_email,
  owner_user_id: commitment.owner_user_id,
  owner_name: commitment.owner_name,
  due_date: commitment.due_date,
  status: commitment.status,
  account_name: commitment.account_name,
  contact_id: commitment.contact_id,
  deal_id: commitment.deal_id,
  project_id: commitment.project_id,
  task_id: commitment.task_id,
  invoice_id: commitment.invoice_id,
  ticket_id: commitment.ticket_id,
  ai_execution_id: commitment.ai_execution_id,
  waived_reason: commitment.waived_reason,
  disputed_reason: commitment.disputed_reason,
  encrypted_payload: commitment.encrypted_payload,
  updated_at: commitment.updated_at,
  created_at: commitment.created_at,
}));

const evidenceHash = sha256(canonicalJson({
  id: evidence.id,
  company_id: evidence.company_id,
  commitment_id: evidence.commitment_id,
  evidence_type: evidence.evidence_type,
  title: evidence.title,
  summary: evidence.summary,
  source_table: evidence.source_table,
  source_record_id: evidence.source_record_id,
  content_hash: evidence.content_hash,
  recorded_by_user_id: evidence.recorded_by_user_id,
  recorded_by_name: evidence.recorded_by_name,
  created_at: evidence.created_at,
}));

const payload = {
  commitment_event_count: 1,
  commitment_id: commitmentId,
  commitment_prev_event_hash: GENESIS,
  evidence_id: evidenceId,
  evidence_state_hash: evidenceHash,
  state_hash: stateHash,
};
const canonicalPayload = canonicalJson(payload);
const payloadHash = sha256(canonicalPayload);

const eventBase = {
  actor_name: 'Demo Contractor',
  actor_role: 'admin',
  actor_user_id: 'usr-demo',
  company_id: companyId,
  created_at: now,
  event_type: 'commitment_created',
  payload_hash: payloadHash,
  prev_hash: GENESIS,
  sequence_num: 1,
  subject_id: commitmentId,
  subject_type: 'commitment',
};
const eventHash = sha256(canonicalJson(eventBase));
commitment.latest_event_hash = eventHash;

const event = {
  id: eventId,
  company_id: companyId,
  sequence_num: 1,
  event_type: eventBase.event_type,
  subject_type: eventBase.subject_type,
  subject_id: eventBase.subject_id,
  actor_user_id: eventBase.actor_user_id,
  actor_name: eventBase.actor_name,
  actor_role: eventBase.actor_role,
  canonical_payload: canonicalPayload,
  payload_hash: payloadHash,
  prev_hash: GENESIS,
  event_hash: eventHash,
  checkpoint_id: checkpointId,
  created_at: now,
};

const checkpointBase = {
  checkpoint_date: '2026-11-18',
  company_id: companyId,
  end_sequence: 1,
  event_count: 1,
  first_event_hash: eventHash,
  id: checkpointId,
  key_id: keyId,
  last_event_hash: eventHash,
  merkle_root: eventHash,
  start_sequence: 1,
};
const signature = crypto.sign(null, Buffer.from(canonicalJson(checkpointBase)), privateKey).toString('base64');

const checkpoint = {
  ...checkpointBase,
  public_key_pem: publicKey,
  signature,
  created_at: now,
};

const bundle = {
  bundleVersion: 'ciphersuite-proof-bundle-v1',
  scope: 'company',
  exportedAt: now,
  company: { id: companyId, name: 'Demo Contractor' },
  signingKey: {
    keyId,
    algorithm: 'Ed25519',
    publicKeyPem: publicKey,
    keyFingerprint: sha256(publicKey.trim()),
  },
  commitments: [commitment],
  evidence: [evidence],
  events: [event],
  checkpoints: [checkpoint],
  merkleProofs: {
    [eventId]: {
      eventId,
      checkpointId,
      leafHash: eventHash,
      leafIndex: 0,
      totalLeaves: 1,
      merkleRoot: eventHash,
      steps: [],
    },
  },
};

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'demo-proof-bundle.json');
fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2) + '\n');
console.log(outPath);
