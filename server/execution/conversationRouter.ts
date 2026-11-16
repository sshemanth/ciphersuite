import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile, ModuleKey } from '../../src/types/bizsuite';
import type { AssistantRoute } from '../../src/types/dialogue';
import { readBusinessConfiguration } from './businessConfiguration';
import { PolicyGateError, scanUntrustedInput } from './policyGate';

const nouns: Record<string, ModuleKey> = {
  invoice:'finance', expense:'finance', ticket:'support', employee:'hr', department:'hr',
  contact:'crm', deal:'crm', task:'projects', candidate:'recruitment',
};
export function routeConversation(db: DatabaseSync, user: UserProfile, raw: unknown): AssistantRoute {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 4000) throw new PolicyGateError('Enter a question or request.',400);
  scanUntrustedInput(raw);
  const prompt = raw.trim().replace(/^(?:please\s+|(?:can|could|would) you\s+(?:please\s+)?)/i,'');
  const action = /^(?:add|create|register|open|log)\b/i.test(prompt);
  if (!action) {
    if (/^(?:update|delete|remove|send|change|edit|cancel)\b/i.test(prompt)) return {
      kind:'guidance',prompt,question:'I can create records and answer questions. Please use the department pages to edit or delete existing records.',
    };
    return {kind:'query',prompt};
  }
  const configuration = readBusinessConfiguration(db,user);
  if (!configuration.settings) return {kind:'setup',prompt,question:'Your company needs a one-time setup before I can create records. You can still ask questions about existing data.'};
  const permitted = configuration.settings.unlockedDepartments;
  const noun = /^(?:add|create|register|open|log)\s+(?:(?:a|an|the|new)\s+)?(invoice|expense|ticket|employee|department|contact|deal|task|candidate)\b/i.exec(prompt)?.[1]?.toLowerCase();
  let candidates: Array<{label:string;department:ModuleKey}> = [];
  if (noun) candidates=[{label:noun,department:nouns[noun]}];
  else if (/\bproducr\b/i.test(prompt)) return {kind:'guidance',prompt,question:'Did you mean “Add a product”? Please send the corrected request.'};
  else if (/\bproduct\b/i.test(prompt)) {
    if (/\b(?:inventory|stock|sku|warehouse|hardware|physical)\b/i.test(prompt)) {
      candidates=[{label:'Stock product · Inventory',department:'inventory'}];
    } else if (/\b(?:subscription|plan|tier|saas|billing\s*cycle|per\s*(?:month|year)|\/mo|\/yr)\b/i.test(prompt)) {
      candidates=[{label:'Subscription plan · Sales',department:'crm'}];
    } else {
      candidates=[{label:'Stock product · Inventory',department:'inventory'}];
      if (configuration.settings.businessType === 'saas') candidates.push({label:'Subscription plan · Sales',department:'crm'});
    }
  } else if (configuration.settings.businessType === 'saas' && /^(?:add|create|register)\b/i.test(prompt)) {
    candidates=[{label:'Subscription plan · Sales',department:'crm'}];
  } else return {kind:'guidance',prompt,question:'What would you like to create? For example, a product, expense, invoice or support ticket.'};
  const choices=candidates.filter(choice=>permitted.includes(choice.department));
  if (!choices.length) return {kind:'guidance',prompt,question:`You don’t have an enabled department for this request. Ask your administrator to enable ${[...new Set(candidates.map(choice=>choice.department === 'crm' ? 'Sales' : choice.department))].join(' or ')}. I haven’t changed any records.`};
  if (choices.length>1) return {kind:'choose',prompt,question:'Is this a stock product or a subscription plan?',choices};
  return {kind:'execute',prompt,department:choices[0].department};
}
