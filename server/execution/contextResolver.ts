import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile, ModuleKey } from '../../src/types/bizsuite';
import type { BusinessType, SessionContext } from '../../src/types/dialogue';
import { PolicyGateError } from './policyGate';
import { buildSchemaContextGraph } from './schemaGraph';

const departments = new Set<ModuleKey>(['crm','inventory','finance','support','hr','projects','recruitment']);
export function resolveContext(db: DatabaseSync, user: UserProfile, requested: string): SessionContext {
  const current = db.prepare('SELECT company_id, allowed_modules FROM users WHERE id = ? AND company_id = ?')
    .get(user.id, user.companyId) as { company_id: string; allowed_modules: string } | undefined;
  if (!current) throw new PolicyGateError('Your session no longer has access to this company.');
  const settings = db.prepare('SELECT business_type, currency, unlocked_departments FROM ai_business_settings WHERE company_id = ?')
    .get(user.companyId) as { business_type: BusinessType; currency: string; unlocked_departments: string } | undefined;
  if (!settings) throw new PolicyGateError('Ask your administrator to configure the business type, currency and unlocked departments before autonomous execution.', 409);
  let allowed: ModuleKey[]; let unlocked: ModuleKey[];
  try { allowed = JSON.parse(current.allowed_modules); unlocked = JSON.parse(settings.unlocked_departments); }
  catch { throw new PolicyGateError('Business access configuration is invalid.', 409); }
  if (!Array.isArray(allowed) || !Array.isArray(unlocked) || !/^[A-Z]{3}$/.test(settings.currency)) {
    throw new PolicyGateError('Business access or currency configuration is invalid.', 409);
  }
  const permitted = allowed.filter((key) => departments.has(key) && unlocked.includes(key));
  const normalized = requested === 'sales' ? 'crm' : requested;
  if (!permitted.includes(normalized as ModuleKey)) {
    throw new PolicyGateError(`That department is locked for your account. You can use: ${permitted.join(', ') || 'no execution departments'}.`);
  }
  return { tenantId: user.companyId, userId: user.id, businessType: settings.business_type,
    currency: settings.currency, unlockedDepartments: permitted, activeDepartment: normalized as ModuleKey,
    schemaVersion: buildSchemaContextGraph(db).version };
}
