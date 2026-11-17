import type { DatabaseSync } from 'node:sqlite';

export function ensureDialogueSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_business_settings (
      company_id TEXT PRIMARY KEY REFERENCES companies(id),
      business_type TEXT NOT NULL CHECK(business_type IN ('saas','retail','general')),
      currency TEXT NOT NULL CHECK(length(currency) = 3),
      unlocked_departments TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_catalogs (
      id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_warehouses (
      id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS crm_subscription_plans (
      id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
      plan_name TEXT NOT NULL, price REAL NOT NULL CHECK(price >= 0),
      billing_cycle TEXT NOT NULL CHECK(billing_cycle IN ('monthly','yearly')),
      catalog_id TEXT NOT NULL REFERENCES ai_catalogs(id), currency TEXT NOT NULL
    );
    CREATE VIEW IF NOT EXISTS ai_saas_plans AS SELECT * FROM crm_subscription_plans;
    CREATE TABLE IF NOT EXISTS ai_dialogues (
      id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), user_id TEXT NOT NULL,
      revision INTEGER NOT NULL, idempotency_key TEXT NOT NULL, original_prompt TEXT NOT NULL,
      state_json TEXT NOT NULL, plan_json TEXT, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ai_dialogues_owner ON ai_dialogues(company_id,user_id,id);
  `);
  const columns = db.prepare('PRAGMA table_info(inv_products)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'warehouse_id')) {
    db.exec('ALTER TABLE inv_products ADD COLUMN warehouse_id TEXT REFERENCES ai_warehouses(id)');
  }
  const dialogueColumns = db.prepare('PRAGMA table_info(ai_dialogues)').all() as Array<{ name: string }>;
  if (!dialogueColumns.some((column) => column.name === 'last_request_hash')) db.exec('ALTER TABLE ai_dialogues ADD COLUMN last_request_hash TEXT');
  if (!dialogueColumns.some((column) => column.name === 'last_revision')) db.exec('ALTER TABLE ai_dialogues ADD COLUMN last_revision INTEGER');
  if (!dialogueColumns.some((column) => column.name === 'initial_request_hash')) db.exec('ALTER TABLE ai_dialogues ADD COLUMN initial_request_hash TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_ai_dialogues_idempotency ON ai_dialogues(company_id,idempotency_key)');
}
