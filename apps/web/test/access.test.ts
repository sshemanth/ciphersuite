import test from 'node:test';
import assert from 'node:assert/strict';
import { availableModules, requireModule, MODULES } from '../lib/access.js';
import { DEPARTMENTS, type Principal } from '../../../packages/contracts/src/index';

function makePrincipal(role: 'staff' | 'manager' | 'admin', entitlements: ('sales' | 'support' | 'inventory' | 'billing' | 'hr' | 'analytics' | 'security')[]): Principal {
  return {
    tenantId: '00000000-0000-0000-0000-000000000001',
    subject: '00000000-0000-0000-0000-000000000002',
    role,
    entitlements,
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
  };
}

test('Modular 7-department access gating restricts visibility by role and entitlement', () => {
  // Staff with all entitlements can access staff-level modules, but not HR (manager) or Security (admin)
  const staffAll = makePrincipal('staff', [...DEPARTMENTS]);
  const available = availableModules(staffAll);
  assert.ok(available.includes('sales'));
  assert.ok(available.includes('support'));
  assert.ok(available.includes('inventory'));
  assert.ok(available.includes('billing'));
  assert.ok(available.includes('analytics'));
  assert.ok(!available.includes('hr'), 'Staff should not have access to HR');
  assert.ok(!available.includes('security'), 'Staff should not have access to Security');

  // Manager with HR entitlement can access HR
  const managerWithHr = makePrincipal('manager', ['sales', 'hr']);
  const managerModules = availableModules(managerWithHr);
  assert.deepEqual(managerModules, ['sales', 'hr']);

  // Admin with security entitlement can access Security
  const admin = makePrincipal('admin', ['security']);
  const adminModules = availableModules(admin);
  assert.deepEqual(adminModules, ['security']);
});

test('requireModule throws when accessing unentitled or unauthorized department', () => {
  const staff = makePrincipal('staff', ['sales']);
  assert.equal(requireModule(staff, 'sales'), 'sales');
  
  assert.throws(() => {
    requireModule(staff, 'billing');
  }, /Access denied for this department or role/);

  assert.throws(() => {
    requireModule(staff, 'security');
  }, /Access denied for this department or role/);
});
