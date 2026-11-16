import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile } from '../../src/types/bizsuite';
import type { DialogueRequest, DialogueResponse, DialogueState, HintChip, SlotValue } from '../../src/types/dialogue';
import type { ExecutionPlan } from '../../src/types/execution';
import { createId } from '../db';
import { resolveContext } from './contextResolver';
import { getScopedSlots, resolveIntent } from './scopedSlotRegistry';
import { PolicyGateError, scanUntrustedInput } from './policyGate';
import { hashState } from './canonical';
import { buildSchemaContextGraph } from './schemaGraph';

/** Normalize only explicit calendar dates; never choose a day/month convention. */
function dateCandidates(text: string): string[] {
  const candidates: string[] = [];
  const add = (year: string, month: number, day: number) => {
    const iso = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(Date.parse(iso)) &&
      new Date(iso).toISOString().slice(0,10) === iso) candidates.push(iso);
  };
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) add(iso[1],Number(iso[2]),Number(iso[3]));
  const numeric = /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/.exec(text);
  if (numeric) {
    add(numeric[4],Number(numeric[1]),Number(numeric[3]));
    add(numeric[4],Number(numeric[3]),Number(numeric[1]));
  }
  const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s*,?\s*(\d{4})$/i.exec(text);
  const monthFirst = /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})$/i.exec(text);
  const monthName = (dayFirst?.[2] ?? monthFirst?.[1])?.toLowerCase();
  if (monthName) {
    const month = months.findIndex(name => name === monthName || name.slice(0,3) === monthName);
    if (month >= 0) add((dayFirst ?? monthFirst)![3],month + 1,Number(dayFirst?.[1] ?? monthFirst?.[2]));
  }
  return [...new Set(candidates)];
}

function parseSlots(prompt: string, saas: boolean, conflicts: string[] = []): Record<string, SlotValue> {
  const slots: Record<string, SlotValue> = {};
  let rest = prompt.trim();
  const take = (key: string, expression: RegExp, transform: (value: string) => SlotValue = (value) => value.trim()) => {
    const global = new RegExp(expression.source,expression.flags.includes('g') ? expression.flags : `${expression.flags}g`);
    const matches = [...rest.matchAll(global)];
    if (matches.length) {
      const values = matches.map((match) => transform(match[1]));
      if (new Set(values.map(String)).size > 1) conflicts.push(key);
      slots[key] = values[0];
      rest = rest.replace(global, ' ').trim();
    }
  };
  if (saas) {
    take('catalog', /\s+(?:to|in)\s+(.+)$/i);
    const moneyTokens = Array.from(rest.matchAll(/(?:\$|\b(?:at|for|price)\s+)([+-]?[\d,.]+)/gi), (match) => match[1]);
    if (new Set(moneyTokens.map((value) => Number(value.replaceAll(',', '')))).size > 1) conflicts.push('price');
    const cycles = Array.from(rest.matchAll(/(?:\/\s*(mo(?:nth)?|yr|year)\b|\b(monthly|yearly|annual)\b)/gi), (match) => /^(mo|monthly)/i.test(match[1] || match[2]) ? 'monthly' : 'yearly');
    if (new Set(cycles).size > 1) conflicts.push('billing_cycle');
    const price = /\s+(?:at|for|price)\s+\$?([^\s/]+)\s*(?:\/\s*([a-z]+)|\s+(monthly|yearly))?/i.exec(rest);
    if (price) {
      slots.price = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(price[1]) ? Number(price[1].replaceAll(',', '')) : price[1];
      const cycle = price[2] || price[3];
      if (cycle) slots.billing_cycle = /^(mo|month|monthly)$/i.test(cycle) ? 'monthly' : /^(yr|year|yearly|annual)$/i.test(cycle) ? 'yearly' : cycle.toLowerCase();
      rest = rest.replace(price[0], '').trim();
    }
  } else {
    take('category', /\s+category\s+(.+?)(?=\s+(?:price|unit_price|stock_qty|stock|quantity|qty|warehouse|sku|reorder_level|which is)\b|[,\.]|$)/i);
    take('warehouse', /\s+(?:warehouse|at warehouse|in warehouse)\s+(.+?)(?=\s+(?:price|unit_price|category|stock_qty|stock|quantity|qty|at warehouse|in warehouse)\b|$)/i);
    take('unit_price', /\s+(?:unit price|unit_price|price|at)\s+\$?([^\s/]+)/i, (value) => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value) ? Number(value.replaceAll(',', '')) : value);
    take('stock_qty', /\s+(?:stock_qty|stock|quantity|qty)\s+([^\s,]+)/i,
      (value) => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value) ? Number(value.replaceAll(',', '')) : value);
    take('sku', /\s+(?:with\s+)?sku\s+([\w-]+)/i);
  }
  rest = rest
    .replace(/^(?:add|create|register)\s+(?:(?:a|an|the|new)\s+)?(?:product\b\s*)?/i, '')
    .replace(/^(?:named|called)\s+/i, '')
    .replace(/\s+which\s+is\s+inventory\b/i, '')
    .replace(/[,"]+$/g, '')
    .trim();
  if (rest && !/^(?:a\s+)?product$/i.test(rest)) {
    if (saas) {
      slots.plan_name = rest;
    } else {
      slots.item_name = rest;
      slots.name = rest;
    }
  }
  return slots;
}

export function processDialogue(db: DatabaseSync, user: UserProfile, input: DialogueRequest): DialogueResponse {
  if (!input || typeof input.prompt !== 'string' || input.prompt.length > 4000 || typeof input.activeDepartment !== 'string') {
    throw new PolicyGateError('Provide a prompt and active department.', 400);
  }
  if (typeof input.idempotencyKey !== 'string' || !/^[A-Za-z0-9_.:-]{8,160}$/.test(input.idempotencyKey)) {
    throw new PolicyGateError('Provide an idempotency key of 8–160 letters, digits or . _ : - characters.', 400);
  }
  if (input.prompt.trim()) scanUntrustedInput(input.prompt);
  scanUntrustedInput(input.answers ?? {});
  const context = resolveContext(db, user, input.activeDepartment);
  const requestHash = hashState({ companyId:user.companyId,userId:user.id,dialogueId:input.dialogueId,
    revision:input.revision,prompt:input.prompt,answers:input.answers ?? {},activeDepartment:context.activeDepartment,idempotencyKey:input.idempotencyKey });
  if (!input.dialogueId) {
    const initial = db.prepare('SELECT user_id, initial_request_hash, state_json, plan_json FROM ai_dialogues WHERE company_id = ? AND idempotency_key = ? ORDER BY updated_at, id LIMIT 1')
      .get(user.companyId,input.idempotencyKey) as {user_id:string;initial_request_hash:string|null;state_json:string;plan_json:string|null} | undefined;
    if (initial) {
      if (initial.user_id !== user.id || initial.initial_request_hash !== requestHash) throw new PolicyGateError('This idempotency key is already bound to a different conversation request.',409);
      const stored: DialogueState = JSON.parse(initial.state_json);
      if (stored.context.businessType !== context.businessType || stored.context.currency !== context.currency || stored.context.activeDepartment !== context.activeDepartment || stored.context.schemaVersion !== context.schemaVersion) {
        throw new PolicyGateError('Business context changed. Start a new conversation.',409);
      }
      return {dialogue:{...stored,context},plan:initial.plan_json ? JSON.parse(initial.plan_json) : undefined};
    }
  }
  const saas = context.businessType === 'saas';
  let previous: DialogueState | undefined;
  let originalPrompt = input.prompt;
  let previousPlan: ExecutionPlan | undefined;
  if (input.dialogueId) {
    const row = db.prepare('SELECT state_json, original_prompt, plan_json, idempotency_key, last_request_hash, last_revision FROM ai_dialogues WHERE id = ? AND company_id = ? AND user_id = ?')
      .get(input.dialogueId, user.companyId, user.id) as { state_json: string; original_prompt: string; plan_json: string | null; idempotency_key: string; last_request_hash: string | null; last_revision: number | null } | undefined;
    if (!row) throw new PolicyGateError('That conversation was not found in your account.', 404);
    previous = JSON.parse(row.state_json);
    if (!previous) throw new PolicyGateError('This conversation has changed. Reload it before replying.', 409);
    if (row.idempotency_key !== input.idempotencyKey) throw new PolicyGateError('Keep the original idempotency key when continuing a conversation.', 409);
    if (previous.context.businessType !== context.businessType || previous.context.currency !== context.currency || previous.context.activeDepartment !== context.activeDepartment || previous.context.schemaVersion !== context.schemaVersion) {
      throw new PolicyGateError('Business context changed. Start a new conversation.', 409);
    }
    originalPrompt = row.original_prompt;
    previousPlan = row.plan_json ? JSON.parse(row.plan_json) : undefined;
    if (input.revision === row.last_revision && requestHash === row.last_request_hash) {
      return { dialogue: { ...previous, context }, plan: previousPlan };
    }
    if (input.revision !== previous.revision) throw new PolicyGateError('This conversation has changed. Reload it before replying.', 409);
    if (previous.status === 'READY') {
      if (Object.keys(input.answers ?? {}).length || (input.prompt.trim() && input.prompt !== originalPrompt)) {
        throw new PolicyGateError('This conversation is complete. Start a new conversation for a different action.', 409);
      }
      return { dialogue: { ...previous, context }, plan: previousPlan };
    }
  }
  const intent = previous?.intent ?? resolveIntent(input.prompt, context);
  const product = intent === 'create_product';
  const registry = getScopedSlots(context, intent);
  const slots = { ...(previous?.slots ?? {}) };
  const answers = input.answers ?? {};
  if (typeof answers !== 'object' || Array.isArray(answers)) throw new PolicyGateError('Slot answers must be an object.', 400);
  for (const [key, value] of Object.entries(answers)) {
    if (!registry.some((slot) => slot.key === key) || !['string','number'].includes(typeof value)) {
      throw new PolicyGateError(`Unsupported slot answer: ${key}.`, 400);
    }
    slots[key] = typeof value === 'string' ? value.trim() : value;
  }
  const conflictingSlots: string[] = [];
  if (!previous && product) {
    const parsed = parseSlots(input.prompt, saas, conflictingSlots);
    for (const [key, value] of Object.entries(parsed)) {
      if (Object.hasOwn(answers,key) && String(answers[key]).toLowerCase() !== String(value).toLowerCase()) conflictingSlots.push(key);
      slots[key] = value;
    }
  }
  else if (previous && input.prompt.trim()) {
    if (product && /^(?:add|create|register)\b/i.test(input.prompt.trim())) Object.assign(slots, parseSlots(input.prompt, saas, conflictingSlots));
    else {
      const next = previous.ambiguousSlots[0] ?? previous.missingSlots[0];
      const definition = registry.find((slot) => slot.key === next);
      // A chip's display label is not an answer to an unrelated missing field.
      if (definition && Object.keys(answers).length === 0) {
        const text = input.prompt.trim();
        const numeric = text.replace(/^\$/, '').replaceAll(',', '');
        slots[next] = definition.type === 'money' || definition.type === 'integer' || definition.type === 'number' ? Number(numeric) : text;
      }
    }
  }
  if (!product) {
    // Explicit field assignments are unambiguous and never borrow form defaults.
    const assignments = /\b([a-z_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^;\n]+?))(?=\s*;|\n|$)/g;
    const assigned = new Map<string,string>();
    for (const match of input.prompt.matchAll(assignments)) {
      const field = registry.find((definition) => definition.key === match[1]);
      if (!field) throw new PolicyGateError(`Unsupported slot answer: ${match[1]}.`,400);
      const value = (match[2] ?? match[3] ?? match[4]).trim();
      if ((assigned.has(field.key) && assigned.get(field.key) !== value) || (Object.hasOwn(answers,field.key) && String(answers[field.key]) !== value)) conflictingSlots.push(field.key);
      assigned.set(field.key,value);
      slots[field.key] = field.type === 'number' ? Number(value) : value;
    }
  }
  const missing: string[] = []; const ambiguous: string[] = [...conflictingSlots]; const hints: HintChip[] = [];
  const currencyDigits = new Intl.NumberFormat('en',{style:'currency',currency:context.currency}).resolvedOptions().maximumFractionDigits;
  const hasValidMoneyPrecision = (value: number) => {
    const [mantissa,exponent = '0'] = String(value).toLowerCase().split('e');
    return Math.max(0,(mantissa.split('.')[1]?.length ?? 0) - Number(exponent)) <= (currencyDigits ?? 2);
  };
  for (const definition of registry) {
    let value = slots[definition.key];
    if (value === undefined || value === '') { missing.push(definition.key); continue; }
    if (definition.type === 'money' || definition.type === 'integer' || definition.type === 'number') {
      if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)) value = slots[definition.key] = Number(value);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000_000 || (definition.type === 'integer' && !Number.isSafeInteger(value)) || (definition.type === 'money' && !hasValidMoneyPrecision(value))) ambiguous.push(definition.key);
    } else if (typeof value !== 'string' || value.length > 200) ambiguous.push(definition.key);
    else if (definition.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ambiguous.push(definition.key);
    else if (definition.type === 'date') {
      const candidates = dateCandidates(value);
      if (candidates.length === 1) slots[definition.key] = candidates[0];
      else ambiguous.push(definition.key);
    }
    else if (definition.type === 'select' && !definition.options?.includes(value)) ambiguous.push(definition.key);
    else if (definition.type === 'cycle') {
      const normalized = /^(monthly|mo|month)$/i.test(value) ? 'monthly' : /^(yearly|annual|year|yr)$/i.test(value) ? 'yearly' : '';
      if (!normalized) ambiguous.push(definition.key); else slots[definition.key] = normalized;
    }
  }
  const referenceSlot = saas ? 'catalog' : 'warehouse';
  const referenceTable = saas ? 'ai_catalogs' : 'ai_warehouses';
  const references = product ? db.prepare(`SELECT id, name FROM ${referenceTable} WHERE company_id = ? ORDER BY name, id LIMIT 100`).all(user.companyId) as Array<{ id: string; name: string }> : [];
  const referenceValue = slots[referenceSlot];
  if (typeof referenceValue === 'string') {
    const matches = references.filter((row) => row.id === referenceValue || row.name.toLowerCase() === referenceValue.toLowerCase());
    if (matches.length === 1) slots[referenceSlot] = matches[0].id;
    else if (!ambiguous.includes(referenceSlot)) ambiguous.push(referenceSlot);
  }
  for (const row of references) hints.push({ slot: referenceSlot, label: row.name, value: row.id });
  if (product && saas) hints.push({ slot: 'billing_cycle', label: 'Monthly', value: 'monthly' }, { slot: 'billing_cycle', label: 'Yearly', value: 'yearly' });
  else if (product) {
    const categories = db.prepare('SELECT DISTINCT category FROM inv_products WHERE company_id = ? ORDER BY category LIMIT 20').all(user.companyId) as Array<{ category: string }>;
    for (const row of categories) hints.push({ slot: 'category', label: row.category, value: row.category });
  }
  for (const definition of registry) for (const option of definition.options ?? []) hints.push({slot:definition.key,label:option,value:option});
  scanUntrustedInput(slots);
  scanUntrustedInput(hints);
  const status = ambiguous.length ? 'AMBIGUOUS' : missing.length ? 'INCOMPLETE' : 'READY';
  const needed = [...ambiguous, ...missing.filter((slot) => !ambiguous.includes(slot))];
  const first = registry.find((slot) => slot.key === needed[0]);
  const dateChoices = first?.type === 'date' && typeof slots[first.key] === 'string'
    ? dateCandidates(slots[first.key] as string) : [];
  const dateHelp = first?.type !== 'date' ? '' : dateChoices.length > 1
    ? ` Did you mean ${dateChoices.join(' or ')}? Reply with YYYY-MM-DD or a written date such as 12 July 2026.`
    : ' Use YYYY-MM-DD (for example, 2026-07-12) or a written date such as 12 July 2026. Enter a valid calendar date.';
  const dialogue: DialogueState = {
    dialogueId: previous?.dialogueId ?? createId('dlg'), revision: (previous?.revision ?? 0) + 1,
    context, intent, status, slots, missingSlots: missing, ambiguousSlots: ambiguous,
    question: status === 'READY' ? 'All required details are complete. Executing now.' : `${ambiguous.length ? 'Please clarify' : 'What is'} the ${first?.label}?${dateHelp}${!references.length && needed.includes(referenceSlot) ? ` Ask your administrator to provision a ${referenceSlot} first.` : ''}`,
    hints: hints.filter((hint) => needed.includes(hint.slot)),
  };
  let plan: ExecutionPlan | undefined;
  if (status === 'READY') {
    const payload: Record<string,SlotValue> = !product ? { ...slots } : saas ? { plan_name: slots.plan_name, price: slots.price, billing_cycle: slots.billing_cycle, catalog_id: slots.catalog, currency: context.currency }
      : { name: slots.name ?? slots.item_name, sku: slots.sku, stock_qty: slots.stock_qty, warehouse_id: slots.warehouse, unit_price: slots.unit_price, category: slots.category };
    const entityKey = !product ? intent.slice(7) : saas ? 'subscription_plans' : 'products';
    const graphEntity = buildSchemaContextGraph(db).entities.find((entity) => entity.entity === `${context.activeDepartment}/${entityKey}`);
    if (!graphEntity?.columns.length) throw new PolicyGateError('The workflow schema is unavailable.',409);
    if (graphEntity.columns.some((column) => column.name === 'created_at') && !Object.hasOwn(payload,'created_at')) payload.created_at = new Date().toISOString();
    plan = { id: createId('plan'), idempotencyKey: input.idempotencyKey, prompt: originalPrompt,
      steps: [{ stepId: 'step-1', moduleKey: context.activeDepartment, entityKey, action: 'create', payload, description: `Execute ${intent}` }],
      metadata: { requestedByUserId: user.id, requestedAt: new Date().toISOString(), totalSteps: 1 },
    };
    Object.assign(plan, { context, intent });
  }
  if (previous) {
    const updated = db.prepare('UPDATE ai_dialogues SET revision = ?, state_json = ?, plan_json = ?, updated_at = ?, last_request_hash = ?, last_revision = ? WHERE id = ? AND company_id = ? AND user_id = ? AND revision = ?')
      .run(dialogue.revision, JSON.stringify(dialogue), plan ? JSON.stringify(plan) : null, new Date().toISOString(), requestHash, input.revision ?? null, dialogue.dialogueId, user.companyId, user.id, previous.revision);
    if (!updated.changes) throw new PolicyGateError('This conversation changed while processing. Reload it.', 409);
  } else {
    db.prepare('INSERT INTO ai_dialogues (id,company_id,user_id,revision,idempotency_key,original_prompt,state_json,plan_json,updated_at,last_request_hash,last_revision,initial_request_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(dialogue.dialogueId, user.companyId, user.id, dialogue.revision, input.idempotencyKey, originalPrompt, JSON.stringify(dialogue), plan ? JSON.stringify(plan) : null, new Date().toISOString(), requestHash, input.revision ?? null, requestHash);
  }
  return { dialogue, plan };
}
