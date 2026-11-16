import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile, ModuleKey } from '../../src/types/bizsuite';
import { createId } from '../db';
import { PolicyGateError, scanUntrustedInput } from './policyGate';
import { integrationStatus } from './runtimeIntegrations';

const departments = ['crm','inventory','finance','support','hr','projects','recruitment'] as const;
export function readBusinessConfiguration(db: DatabaseSync, user: UserProfile) {
  const row = db.prepare('SELECT business_type,currency,unlocked_departments FROM ai_business_settings WHERE company_id=?')
    .get(user.companyId) as {business_type:string;currency:string;unlocked_departments:string} | undefined;
  const unlocked: ModuleKey[] = row ? JSON.parse(row.unlocked_departments) : [];
  const permitted = unlocked.filter(key => user.allowedModules.includes(key));
  return {
    settings: row ? { businessType: row.business_type, currency: row.currency, unlockedDepartments: permitted } : null,
    catalogs: permitted.includes('crm') ? db.prepare('SELECT id,name FROM ai_catalogs WHERE company_id=? ORDER BY name,id').all(user.companyId) : [],
    warehouses: permitted.includes('inventory') ? db.prepare('SELECT id,name FROM ai_warehouses WHERE company_id=? ORDER BY name,id').all(user.companyId) : [],
    integrations: integrationStatus(),
  };
}
export function writeBusinessConfiguration(db: DatabaseSync, user: UserProfile, input: unknown) {
  if (user.role !== 'admin') throw new PolicyGateError('Only administrators can configure business execution.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new PolicyGateError('Invalid business configuration.', 400);
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some(key => !['businessType','currency','unlockedDepartments','catalogs','warehouses'].includes(key))) {
    throw new PolicyGateError('Unknown business configuration field.', 400);
  }
  const {businessType,currency,unlockedDepartments} = body;
  if (!['saas','retail','general'].includes(String(businessType)) || typeof currency !== 'string' ||
    !/^[A-Z]{3}$/.test(currency) || !Intl.supportedValuesOf('currency').includes(currency) ||
    !Array.isArray(unlockedDepartments) || unlockedDepartments.length > departments.length ||
    unlockedDepartments.some(key => !departments.includes(key) || !user.allowedModules.includes(key))) {
    throw new PolicyGateError('Choose a valid business type, ISO currency and permitted departments.', 400);
  }
  scanUntrustedInput(input);
  const referenceSets: Array<{table: string; prefix: string; rows: Array<{id?:string;name:string}>}> = [];
  for (const [field, table, prefix] of [['catalogs','ai_catalogs','cat'],['warehouses','ai_warehouses','wh']] as const) {
    const rows = body[field] ?? [];
    if (!Array.isArray(rows) || rows.length > 100 || rows.some(row => !row || typeof row !== 'object' ||
      Object.keys(row).some(key => !['id','name'].includes(key)) || typeof row.name !== 'string' ||
      !row.name.trim() || row.name.length > 200 || (row.id !== undefined && typeof row.id !== 'string'))) {
      throw new PolicyGateError(`Provide at most 100 valid ${field}.`, 400);
    }
    referenceSets.push({table,prefix,rows});
  }
  db.exec('SAVEPOINT ai_business_configuration');
  try {
    db.prepare(`INSERT INTO ai_business_settings(company_id,business_type,currency,unlocked_departments) VALUES(?,?,?,?)
      ON CONFLICT(company_id) DO UPDATE SET business_type=excluded.business_type,currency=excluded.currency,unlocked_departments=excluded.unlocked_departments`)
      .run(user.companyId, String(businessType), currency, JSON.stringify([...new Set(unlockedDepartments)]));
    for (const {table,prefix,rows} of referenceSets) {
      for (const row of rows) {
        if (row.id) {
          const updated = db.prepare(`UPDATE ${table} SET name=? WHERE id=? AND company_id=?`).run(row.name.trim(),row.id,user.companyId);
          if (!updated.changes) throw new PolicyGateError('The selected reference is not owned by your company.', 400);
        } else {
          const existing = db.prepare(`SELECT id FROM ${table} WHERE company_id=? AND lower(name)=lower(?)`).get(user.companyId,row.name.trim());
          if (!existing) db.prepare(`INSERT INTO ${table}(id,company_id,name) VALUES(?,?,?)`).run(createId(prefix),user.companyId,row.name.trim());
        }
      }
    }
    db.exec('RELEASE ai_business_configuration');
  } catch (error) {
    db.exec('ROLLBACK TO ai_business_configuration'); db.exec('RELEASE ai_business_configuration'); throw error;
  }
  return readBusinessConfiguration(db,user);
}
