import type { DatabaseSync } from 'node:sqlite';
import type { ModuleKey, UserProfile } from '../../src/types/bizsuite';
import type { ExecutionPlan, ExecutionStep, ProofReceipt } from '../../src/types/execution';
import type { WorkbenchResponse } from '../../src/types/assistantWorkbench';
import { createId } from '../db';
import { getModuleDefinition } from '../../src/config/moduleRegistry';
import { computeInvoiceAmounts } from '../domainServices';
import { processStatelessChat } from '../../ai/orchestrator';
import { searchKnowledge, visibleKnowledgeDocuments } from '../knowledge';
import { hashState } from './canonical';
import { resolveContext } from './contextResolver';
import { executePlanSync } from './engine';
import { PolicyGateError, scanUntrustedInput, validatePlanPolicy } from './policyGate';
import { scanWithSkillSpector } from './runtimeIntegrations';

interface RecordRef { module: ModuleKey; entity: string; id: string }
interface PendingAssignment { refs: RecordRef[]; assignee: string; target?: RecordRef; userId?: string }
interface ThreadState {
  refs: RecordRef[];
  creation?: {module: 'finance' | 'inventory'; entity: 'invoices' | 'products'; slots: Record<string, string | number>};
  onboarding?: Record<string,string | number>;
  assignment?: PendingAssignment;
  plan?: ExecutionPlan;
  preconditions?: Array<{ref:RecordRef;hash:string}>;
  contexts?: Array<{ department: string; hash: string }>;
}
interface ThreadRow { id: string; revision: number; state_json: string; expires_at: string }
interface TurnInput { prompt: string; threadId?: string; revision?: number; receiptId?: string }
const ttl = 30 * 60_000;

export function ensureWorkbenchSchema(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS ai_assistant_threads (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), user_id TEXT NOT NULL REFERENCES users(id),
    revision INTEGER NOT NULL, state_json TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_assistant_threads_owner ON ai_assistant_threads(company_id,user_id,expires_at);
    CREATE TABLE IF NOT EXISTS ai_assistant_turns (
    company_id TEXT NOT NULL, user_id TEXT NOT NULL, request_key TEXT NOT NULL, request_hash TEXT NOT NULL,
    response_json TEXT NOT NULL, access_hash TEXT NOT NULL, expires_at TEXT NOT NULL, PRIMARY KEY(company_id,user_id,request_key));`);
}

const targets: Record<string,{ table: string; field: string; label: string }> = {
  'projects/tasks': { table: 'proj_tasks',field: 'assignee_name',label: 'title' },
  'support/tickets': { table: 'sup_tickets',field: 'assignee_name',label: 'subject' },
  'crm/deals': { table: 'crm_deals',field: 'owner_name',label: 'title' },
  'crm/contacts': { table: 'crm_contacts',field: 'owner_name',label: 'full_name' },
};
function currentUser(db: DatabaseSync, user: UserProfile): UserProfile {
  const row = db.prepare('SELECT role,allowed_modules FROM users WHERE id=? AND company_id=?').get(user.id,user.companyId) as {role:UserProfile['role'];allowed_modules:string}|undefined;
  if (!row) throw new PolicyGateError('Your account no longer belongs to this company.');
  const modules = JSON.parse(row.allowed_modules);
  if (!Array.isArray(modules) || !modules.includes('assistant')) throw new PolicyGateError('Assistant access is required.');
  return {...user,role:row.role,allowedModules:modules};
}
function readableRefs(db: DatabaseSync,user: UserProfile,refs: RecordRef[]) {
  return refs.filter(ref => {
    const def=targets[`${ref.module}/${ref.entity}`];
    return !!def && user.allowedModules.includes(ref.module) && !!db.prepare(`SELECT id FROM ${def.table} WHERE id=? AND company_id=?`).get(ref.id,user.companyId);
  });
}
function refsFromReceipt(db:DatabaseSync,user:UserProfile,id:string):RecordRef[] {
  const row=db.prepare('SELECT receipt_json FROM ai_proof_receipts WHERE id=? AND company_id=? AND actor_user_id=?').get(id,user.companyId,user.id) as {receipt_json:string}|undefined;
  if(!row) throw new PolicyGateError('That receipt is not available to your account.',404);
  const receipt=JSON.parse(row.receipt_json) as ProofReceipt;
  if(receipt.status!=='COMPLETED') return [];
  return readableRefs(db,user,receipt.stepProofs.map(s=>({module:s.moduleKey,entity:s.entityKey,id:s.targetId})));
}
function planFor(user:UserProfile,prompt:string,steps:ExecutionStep[]):ExecutionPlan {
  return {id:createId('plan'),idempotencyKey:createId('workflow'),prompt,steps,
    metadata:{requestedByUserId:user.id,requestedAt:new Date().toISOString(),totalSteps:steps.length}};
}
function contextsFor(db:DatabaseSync,user:UserProfile,plan:ExecutionPlan) {
  return [...new Set(plan.steps.map(s=>s.moduleKey))].map(department=>({department,hash:hashState(resolveContext(db,user,department))}));
}
function preview(db:DatabaseSync,user:UserProfile,state:ThreadState,plan:ExecutionPlan):WorkbenchResponse {
  validatePlanPolicy(db,user.companyId,user,plan);
  state.contexts=contextsFor(db,user,plan);
  state.plan=plan;
  state.preconditions=plan.steps.filter(step=>step.action==='update' && step.targetId).map(step=>{
    const ref={module:step.moduleKey,entity:step.entityKey,id:step.targetId!};
    const def=targets[`${ref.module}/${ref.entity}`];
    return {ref,hash:hashState(db.prepare(`SELECT * FROM ${def.table} WHERE id=? AND company_id=?`).get(ref.id,user.companyId))};
  });
  return {handled:true,pending:true,answer:`Review the proposed changes:\n${plan.steps.map((s,i)=>`${i+1}. ${s.description}`).join('\n')}\n\nConfirm to execute these steps together, or cancel.`,
    choices:[{label:'Confirm changes',prompt:'confirm'},{label:'Cancel',prompt:'cancel'}]};
}

function creationReply(db: DatabaseSync, user: UserProfile, state: ThreadState, prompt: string, forceForm = false): WorkbenchResponse {
  const creation = state.creation!;
  resolveContext(db, user, creation.module);
  const entity = getModuleDefinition(creation.module)!.entities!.find(item => item.key === creation.entity)!;
  for (const pair of prompt.split(/[;\n]/)) {
    const separator = pair.indexOf('=');
    if (separator < 0) continue;
    const key = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    const field = entity.fields.find(item => item.key === key);
    if (!field) throw new PolicyGateError(`Unknown field ${key}.`, 400);
    if (!value) { delete creation.slots[key]; continue; }
    if (field.type === 'number') {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) throw new PolicyGateError(`${field.label} must be a nonnegative number.`, 400);
      creation.slots[key] = number;
    } else {
      if (value.length > 300) throw new PolicyGateError(`${field.label} is too long.`, 400);
      if (field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw new PolicyGateError(`${field.label} must be a valid date.`, 400);
      if (field.options && !field.options.includes(value)) throw new PolicyGateError(`Choose a valid ${field.label}.`, 400);
      creation.slots[key] = value;
    }
  }
  const task = {module: creation.module, entity: creation.entity, label: entity.singularLabel, values: {...creation.slots}};
  const missing = entity.fields.filter(field => field.required && (creation.slots[field.key] === undefined || creation.slots[field.key] === ''));
  if (missing.length || forceForm) return {handled: true, pending: true, task, answer: `Let’s get the ${entity.singularLabel.toLowerCase()} details together. Complete the fields below, then review before anything is created.`, fields: entity.fields.map(field => ({key: field.key, label: field.label, type: ['number', 'date', 'email'].includes(field.type) ? field.type as 'number' | 'date' | 'email' : 'text', value: String(creation.slots[field.key] ?? ''), options: field.options}))};
  const result = preview(db, user, state, planFor(user, `Create ${entity.singularLabel}`, [{stepId: 'create-record', moduleKey: creation.module, entityKey: creation.entity, action: 'create', payload: {...creation.slots}, description: `Create ${entity.singularLabel.toLowerCase()}: ${Object.entries(creation.slots).map(([key, value]) => `${key}=${value}`).join('; ')}`} ]));
  if (creation.module === 'finance') Object.assign(task.values, computeInvoiceAmounts(Number(creation.slots.net_amount), Number(creation.slots.tax_rate_pct), String(creation.slots.due_date), String(creation.slots.status)));
  return {...result, task, choices: [{label: 'Confirm changes', prompt: 'confirm'}, {label: 'Edit details', prompt: 'edit details'}, {label: 'Cancel', prompt: 'cancel'}]};
}

const onboardingLabels:Record<string,string>={contact_name:'Contact name',account_name:'Customer / account',email:'Contact email',deal_title:'Deal title',deal_value:'Deal value',close_date:'Expected close date',project_name:'Project name',project_code:'Project code',due_date:'Onboarding due date',owner_name:'Owner'};
const onboardingFields=['contact_name','account_name','email','deal_title','deal_value','close_date','project_name','project_code','due_date','owner_name'];
function onboardingForm(slots:Record<string,string|number>):NonNullable<WorkbenchResponse['fields']> {
  return onboardingFields.map(key=>({key,label:onboardingLabels[key],
    type:key==='email'?'email':key==='deal_value'?'number':['due_date','close_date'].includes(key)?'date':'text',
    value:slots[key]===undefined?'':String(slots[key])}));
}
function onboardingReply(db:DatabaseSync,user:UserProfile,state:ThreadState,prompt:string):WorkbenchResponse {
  // Require both departments before accepting customer data into a workflow draft.
  resolveContext(db,user,'crm');resolveContext(db,user,'projects');
  const slots=state.onboarding!;
  const pairs=prompt.split(/[;\n]/).map(s=>s.trim()).filter(s=>s.includes('='));
  for(const pair of pairs) {
    const index=pair.indexOf('='); const key=pair.slice(0,index).trim(); const value=pair.slice(index+1).trim();
    if(!onboardingFields.includes(key)) throw new PolicyGateError(`Unknown onboarding field: ${key}.`,400);
    if(!value || value.length>300) throw new PolicyGateError(`Provide a value up to 300 characters for ${key}.`,400);
    slots[key]=key==='deal_value' ? Number(value.replaceAll(',','')) : value;
  }
  if(slots.deal_value!==undefined && (typeof slots.deal_value!=='number'||!Number.isFinite(slots.deal_value)||slots.deal_value<0)) throw new PolicyGateError('deal_value must be a non-negative number.',400);
  if(slots.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(slots.email))) throw new PolicyGateError('Provide a valid contact email.',400);
  for(const key of ['due_date','close_date']) if(slots[key]) {
    const value=String(slots[key]);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) throw new PolicyGateError(`${key} must be a valid YYYY-MM-DD date.`,400);
  }
  const missing=onboardingFields.filter(key=>slots[key]===undefined);
  if(missing.length) return {handled:true,pending:true,fields:onboardingForm(slots),answer:`Customer onboarding creates a contact, deal, project and onboarding task together.\nPlease complete the customer and project details below. The deal will start as Qualified, the project as active, and the task as standard priority. No records have been created.`};
  // Duplicate identities are a decision, never silently create or merge them.
  const duplicate=db.prepare('SELECT id FROM crm_contacts WHERE company_id=? AND lower(email)=lower(?) LIMIT 1').get(user.companyId,String(slots.email));
  const project=db.prepare('SELECT id FROM proj_projects WHERE company_id=? AND lower(code)=lower(?) LIMIT 1').get(user.companyId,String(slots.project_code));
  if(duplicate||project) return {handled:true,pending:true,fields:onboardingForm(slots),answer:'A contact with this email or a project with this code already exists. Cancel and use the existing records, or correct the email or project code below. No records were created.'};
  let owner=String(slots.owner_name);
  const owners=db.prepare('SELECT id,full_name,allowed_modules FROM users WHERE company_id=? AND lower(full_name)=lower(?)').all(user.companyId,owner) as Array<{id:string;full_name:string;allowed_modules:string}>;
  if(owners.length!==1 || !['crm','projects'].every(module=>JSON.parse(owners[0].allowed_modules).includes(module))) {
    return {handled:true,pending:true,fields:onboardingForm(slots),answer:'Owner must identify one company user with CRM and Projects access. Please provide their exact full name.'};
  }
  owner=owners[0].full_name;slots.owner_name=owner;
  const currency=resolveContext(db,user,'crm').currency;
  const steps:ExecutionStep[]=[
    {stepId:'contact',moduleKey:'crm',entityKey:'contacts',action:'create',payload:{full_name:slots.contact_name,account_name:slots.account_name,email:slots.email,phone:'',owner_name:owner},description:`Create contact ${slots.contact_name} (${slots.email}) for ${slots.account_name}; owner ${owner}`},
    {stepId:'deal',moduleKey:'crm',entityKey:'deals',action:'create',dependsOn:['contact'],payload:{title:slots.deal_title,account_name:slots.account_name,value:slots.deal_value,stage:'Qualified',owner_name:owner,close_date:slots.close_date},description:`Create Qualified deal ${slots.deal_title}; value ${slots.deal_value} ${currency}; expected close ${slots.close_date}; owner ${owner}`},
    {stepId:'project',moduleKey:'projects',entityKey:'projects',action:'create',dependsOn:['deal'],payload:{code:slots.project_code,name:slots.project_name,lead_name:owner,due_date:slots.due_date,status:'active'},description:`Create active project ${slots.project_name} (${slots.project_code}); due ${slots.due_date}; lead ${owner}`},
    {stepId:'task',moduleKey:'projects',entityKey:'tasks',action:'create',dependsOn:['project'],payload:{project_name:'$project.output.name',title:`Onboard ${slots.account_name}`,assignee_name:owner,priority:'standard',due_date:slots.due_date,status:'todo'},description:`Create standard-priority onboarding task for ${slots.account_name}; assigned to ${owner}; due ${slots.due_date}`},
  ];
  return preview(db,user,state,planFor(user,'Customer onboarding',steps));
}

function assignmentReply(db:DatabaseSync,user:UserProfile,state:ThreadState,prompt:string):WorkbenchResponse {
  if(/^select record /i.test(prompt)) {
    const id=prompt.slice('select record '.length).trim();
    const ref=state.assignment!.refs.find(r=>r.id===id);
    if(!ref) throw new PolicyGateError('Choose one of the offered records.',400);
    state.assignment!.target=ref;
  }
  if(/^select owner /i.test(prompt)) state.assignment!.userId=prompt.slice('select owner '.length).trim();
  const assignment=state.assignment!;
  const refs=readableRefs(db,user,assignment.refs);
  if(!refs.length) return {handled:true,pending:true,answer:'The referenced records are no longer available. Cancel and query the records again.'};
  if(assignment.target && !refs.some(ref=>ref.id===assignment.target!.id && ref.module===assignment.target!.module)) throw new PolicyGateError('The chosen record is no longer available.');
  if(!assignment.target && refs.length===1) assignment.target=refs[0];
  if(!assignment.target) return {handled:true,pending:true,answer:'Which record should I assign?',choices:refs.slice(0,20).map(ref=>{
    const def=targets[`${ref.module}/${ref.entity}`];
    const row=db.prepare(`SELECT ${def.label} AS label FROM ${def.table} WHERE id=? AND company_id=?`).get(ref.id,user.companyId) as {label:string};
    return {label:`${row.label} (${ref.id})`,prompt:`select record ${ref.id}`};
  })};
  const ref=assignment.target;resolveContext(db,user,ref.module);
  const users=db.prepare('SELECT id,full_name,allowed_modules FROM users WHERE company_id=?').all(user.companyId) as Array<{id:string;full_name:string;allowed_modules:string}>;
  const normalized=assignment.assignee.toLowerCase();
  const candidates=users.filter(person=>JSON.parse(person.allowed_modules).includes(ref.module) && (assignment.userId ? person.id===assignment.userId : person.full_name.toLowerCase()===normalized || person.full_name.toLowerCase().split(/\s+/).includes(normalized)));
  if(candidates.length!==1) return {handled:true,pending:true,answer:candidates.length ? 'More than one colleague matches. Choose the intended person.' : 'No eligible colleague matches that name. Cancel and retry with an exact full name.',
    choices:candidates.slice(0,20).map(person=>({label:person.full_name,prompt:`select owner ${person.id}`}))};
  assignment.userId=candidates[0].id;
  const def=targets[`${ref.module}/${ref.entity}`];
  const row=db.prepare(`SELECT ${def.label} AS label, ${def.field} AS owner FROM ${def.table} WHERE id=? AND company_id=?`).get(ref.id,user.companyId) as {label:string;owner:string};
  return preview(db,user,state,planFor(user,`Assign ${ref.id} to ${candidates[0].full_name}`,[{stepId:'assign',moduleKey:ref.module,entityKey:ref.entity,action:'update',targetId:ref.id,payload:{[def.field]:candidates[0].full_name},description:`Assign ${row.label} (${ref.id}) from ${row.owner} to ${candidates[0].full_name}`} ]));
}

function captureRefs(calls:Array<{name:string;result:{success:boolean;data?:unknown}}>):RecordRef[] {
  const mapping:Record<string,[ModuleKey,string]>={crm_list_deals:['crm','deals'],crm_get_deal:['crm','deals'],crm_list_contacts:['crm','contacts'],projects_list_tasks:['projects','tasks'],support_list_tickets:['support','tickets']};
  const refs:RecordRef[]=[];
  for(const call of calls) {
    if(!call.result.success) continue;
    if(call.name==='business_get_brief') {
      const sections=(call.result.data as {sections:Array<{module:ModuleKey;records:Array<{id:string}>}>}).sections;
      const entities:Record<string,string>={crm:'deals',projects:'tasks',support:'tickets'};
      for(const section of sections) if(entities[section.module]) for(const row of section.records) refs.push({module:section.module,entity:entities[section.module],id:row.id});
    } else if(mapping[call.name]) {
      const [module,entity]=mapping[call.name];
      const rows=Array.isArray(call.result.data)?call.result.data:[call.result.data];
      for(const row of rows) if(row && typeof row==='object' && typeof row.id==='string') refs.push({module,entity,id:row.id});
    }
  }
  return refs.slice(0,20);
}

export async function runWorkbenchTurn(db:DatabaseSync,sessionUser:UserProfile,input:TurnInput,key:string):Promise<WorkbenchResponse> {
  if(!input || typeof input.prompt!=='string'||!input.prompt.trim()||input.prompt.length>4000 ||
    Object.keys(input).some(k=>!['prompt','threadId','revision','receiptId'].includes(k)) || !/^[A-Za-z0-9_.:-]{8,160}$/.test(key)) throw new PolicyGateError('Provide a prompt and valid request key.',400);
  if((input.threadId!==undefined && (typeof input.threadId!=='string'||input.threadId.length>200)) || (input.receiptId!==undefined && (typeof input.receiptId!=='string'||input.receiptId.length>200))) throw new PolicyGateError('Invalid conversation reference.',400);
  scanUntrustedInput(input.prompt);
  const user=currentUser(db,sessionUser); const now=new Date().toISOString();
  db.prepare('DELETE FROM ai_assistant_threads WHERE company_id=? AND user_id=? AND expires_at < ?').run(user.companyId,user.id,now);
  db.prepare('DELETE FROM ai_assistant_turns WHERE company_id=? AND user_id=? AND expires_at < ?').run(user.companyId,user.id,now);
  const requestHash=hashState(input);
  const initialPermissions=hashState({role:user.role,modules:[...user.allowedModules].sort()});
  const cached=db.prepare('SELECT request_hash,response_json,access_hash FROM ai_assistant_turns WHERE company_id=? AND user_id=? AND request_key=?').get(user.companyId,user.id,key) as {request_hash:string;response_json:string;access_hash:string}|undefined;
  if(cached) {
    if(cached.request_hash!==requestHash) throw new PolicyGateError('Request key is already bound to different input.',409);
    if(cached.access_hash!==initialPermissions) throw new PolicyGateError('Permissions changed. Start a new conversation.',409);
    // Do not disclose previously authorized results after permission revocation.
    const cachedResponse=JSON.parse(cached.response_json) as WorkbenchResponse;
    if(cachedResponse.threadId) {
      const thread=db.prepare('SELECT state_json FROM ai_assistant_threads WHERE id=? AND company_id=? AND user_id=?').get(cachedResponse.threadId,user.companyId,user.id) as {state_json:string}|undefined;
      if(!thread) throw new PolicyGateError('Conversation expired. Start a new conversation.',409);
      const state=JSON.parse(thread.state_json) as ThreadState;
      if(state.refs.some(ref=>!user.allowedModules.includes(ref.module))) throw new PolicyGateError('Conversation permissions changed. Start a new conversation.',409);
    }
    if(cachedResponse.citations?.length) {
      const visible=new Set(visibleKnowledgeDocuments(db,user).map(doc=>doc.id));
      if(cachedResponse.citations.some(c=>!visible.has(c.id))) throw new PolicyGateError('Knowledge sources changed. Search again with a new request key.',409);
    }
    if(cachedResponse.receipt) for(const step of cachedResponse.receipt.stepProofs) resolveContext(db,user,step.moduleKey);
    return cachedResponse;
  }
  let row:ThreadRow|undefined;
  if(input.threadId) {
    row=db.prepare('SELECT id,revision,state_json,expires_at FROM ai_assistant_threads WHERE id=? AND company_id=? AND user_id=?').get(input.threadId,user.companyId,user.id) as ThreadRow|undefined;
    if(!row) throw new PolicyGateError('Conversation expired or is unavailable. Start a new conversation.',404);
    if(input.revision!==row.revision) throw new PolicyGateError('Conversation changed. Retry with the latest conversation revision.',409);
  }
  const state:ThreadState=row?JSON.parse(row.state_json):{refs:[]};
  const prompt=input.prompt.trim().replace(/^(?:please\s+|(?:can|could|would) you\s+(?:please\s+)?)/i,'');
  if(input.receiptId) state.refs=refsFromReceipt(db,user,input.receiptId);
  state.refs=readableRefs(db,user,state.refs);
  let response:WorkbenchResponse;
  let planToExecute:ExecutionPlan|undefined;
  if(/^(?:cancel|never mind|nevermind)$/i.test(prompt)) {
    delete state.plan;delete state.contexts;delete state.preconditions;delete state.onboarding;delete state.assignment;delete state.creation;
    response={handled:true,answer:'Cancelled. No pending changes were executed.'};
  } else if(/^confirm$/i.test(prompt) && state.plan) {
    for(const context of state.contexts??[]) if(hashState(resolveContext(db,user,context.department))!==context.hash) throw new PolicyGateError('Business configuration changed. Cancel and prepare the request again.',409);

    await scanWithSkillSpector({prompt:state.plan.prompt,steps:state.plan.steps});
    // Recheck state revision after the asynchronous scanner to prevent concurrent confirmations.
    if(row && db.prepare('SELECT revision FROM ai_assistant_threads WHERE id=? AND company_id=? AND user_id=?').get(row.id,user.companyId,user.id)?.revision!==row.revision) throw new PolicyGateError('Conversation changed while processing. Retry with its latest revision.',409);
    for(const context of state.contexts??[]) if(hashState(resolveContext(db,user,context.department))!==context.hash) throw new PolicyGateError('Business configuration changed. Cancel and prepare the request again.',409);
    if(state.assignment?.target && state.assignment.userId) {
      const ref=state.assignment.target;
      const person=db.prepare('SELECT full_name,allowed_modules FROM users WHERE id=? AND company_id=?').get(state.assignment.userId,user.companyId) as {full_name:string;allowed_modules:string}|undefined;
      if(!person || !JSON.parse(person.allowed_modules).includes(ref.module) || person.full_name!==state.plan.steps[0].payload[targets[`${ref.module}/${ref.entity}`].field]) throw new PolicyGateError('The colleague’s eligibility changed. Cancel and prepare the assignment again.',409);
    }
    if(state.onboarding) {
      const slots=state.onboarding;
      if(db.prepare('SELECT id FROM crm_contacts WHERE company_id=? AND lower(email)=lower(?) LIMIT 1').get(user.companyId,String(slots.email)) ||
        db.prepare('SELECT id FROM proj_projects WHERE company_id=? AND lower(code)=lower(?) LIMIT 1').get(user.companyId,String(slots.project_code))) throw new PolicyGateError('A contact or project was created since review. Cancel and prepare the workflow again.',409);
      const owners=db.prepare('SELECT allowed_modules FROM users WHERE company_id=? AND full_name=?').all(user.companyId,String(slots.owner_name)) as Array<{allowed_modules:string}>;
      if(owners.length!==1 || !['crm','projects'].every(module=>JSON.parse(owners[0].allowed_modules).includes(module))) throw new PolicyGateError('The onboarding owner is no longer eligible.',409);
    }
    for(const precondition of state.preconditions??[]) {
      const def=targets[`${precondition.ref.module}/${precondition.ref.entity}`];
      const live=db.prepare(`SELECT * FROM ${def.table} WHERE id=? AND company_id=?`).get(precondition.ref.id,user.companyId);
      if(hashState(live??null)!==precondition.hash) throw new PolicyGateError('The record changed since review. Cancel and review a fresh assignment.',409);
    }
    planToExecute=state.plan;
    response={handled:true};
  } else if (/^edit details$/i.test(prompt) && state.creation && state.plan) {
    delete state.plan; delete state.contexts; delete state.preconditions;
    response = creationReply(db, user, state, '', true);
  } else if(state.plan) {
    response={handled:true,pending:true,answer:'A reviewed plan is pending. Confirm to execute it, or cancel before changing the request.',choices:[{label:'Confirm changes',prompt:'confirm'},{label:'Cancel',prompt:'cancel'}]};
  } else if(state.creation) response=creationReply(db,user,state,prompt);
  else if(state.onboarding) response=onboardingReply(db,user,state,prompt);
  else if(state.assignment) response=assignmentReply(db,user,state,prompt);
  else if(/^onboard\s+(?:(?:a|an|the|new)\s+)*customer\b/i.test(prompt)) {
    state.onboarding={};response=onboardingReply(db,user,state,prompt);
  } else if(/^assign\s+(.+?)\s+to\s+(.+)$/i.test(prompt)) {
    const match=/^assign\s+(.+?)\s+to\s+(.+)$/i.exec(prompt)!;
    const target=match[1].trim();
    const refs=/^(?:that|it|this)$/i.test(target)?state.refs:state.refs.filter(ref=>ref.id===target);
    if(!refs.length) response={handled:true,answer:'First show the tasks, tickets, deals or contacts you want to assign, then use “Assign that to Full Name” or “Assign RECORD_ID to Full Name”.'};
    else {state.assignment={refs,assignee:match[2].trim()};response=assignmentReply(db,user,state,prompt);}
  } else if(/\b(?:policy|policies|sop|sops|runbook|knowledge|procedure|procedures)\b/i.test(prompt)) {
    state.refs=[];
    response={handled:true,...searchKnowledge(db,user,prompt)};
  } else if(/^(?:add|create)\s+(?:a\s+|an\s+|new\s+)*(?:invoice|product)\b/i.test(prompt)) {
    const invoice = /\binvoice\b/i.test(prompt);
    state.creation = {module: invoice ? 'finance' : 'inventory', entity: invoice ? 'invoices' : 'products', slots: {}};
    const entity = getModuleDefinition(state.creation.module)!.entities!.find(item => item.key === state.creation!.entity)!;
    for (const field of entity.fields) if (field.defaultValue !== undefined && field.type !== 'date') state.creation.slots[field.key] = typeof field.defaultValue === 'boolean' ? String(field.defaultValue) : field.defaultValue;
    const customer = /\binvoice\s+for\s+([^;=\n]+)$/i.exec(prompt);
    if (customer) state.creation.slots.client_name = customer[1].trim();
    response = creationReply(db, user, state, prompt.includes('=') ? prompt.replace(/^(?:add|create)\s+(?:a\s+|an\s+|new\s+)*(?:invoice|product)\s*/i, '') : '');
  } else if(/^(?:add|create|register|open|log|update|delete|remove|send|change|edit)\b/i.test(prompt)) return {handled:false};
  else {
    // This conversational path exposes read-only tools. Writes use reviewed transactional plans.
    const result=await processStatelessChat(db,user,user.companyId,[],prompt,{readOnly:true});
    if(result.tool_calls_executed.length || !/^(?:ok|okay|got it|thanks|thank you|cool|sounds good|great|noted|understood)[.!]*$/i.test(prompt)) state.refs=captureRefs(result.tool_calls_executed);
    response={handled:true,answer:result.answer};
  }
  const fresh=currentUser(db,user);
  if(hashState({role:fresh.role,modules:[...fresh.allowedModules].sort()})!==initialPermissions) throw new PolicyGateError('Permissions changed while processing. Retry your request.',409);
  if(row && db.prepare('SELECT revision FROM ai_assistant_threads WHERE id=? AND company_id=? AND user_id=?').get(row.id,user.companyId,user.id)?.revision!==row.revision) throw new PolicyGateError('Conversation changed while processing. Retry with its latest revision.',409);
  // No awaits inside this savepoint: business writes, thread revision, and replay result commit together.
  db.exec('SAVEPOINT ai_assistant_turn_commit');
  try {
    if(planToExecute) {
      const result=executePlanSync(db,user.companyId,fresh,planToExecute);
      if(result.success) state.refs=readableRefs(db,user,result.receipt.stepProofs.map(step=>({module:step.moduleKey,entity:step.entityKey,id:step.targetId})));
      response={handled:true,answer:result.success?'Completed the reviewed changes.':`The workflow failed and its business changes were rolled back: ${result.error}`,receipt:result.receipt};
      delete state.plan;delete state.contexts;delete state.preconditions;delete state.onboarding;delete state.assignment;delete state.creation;
    }
    const threadId=row?.id??createId('thread');const revision=(row?.revision??0)+1;
    response={...response,threadId,revision};
    const expiresAt=new Date(Date.now()+ttl).toISOString();
    db.prepare(`INSERT INTO ai_assistant_threads(id,company_id,user_id,revision,state_json,expires_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,state_json=excluded.state_json,expires_at=excluded.expires_at WHERE ai_assistant_threads.company_id=excluded.company_id AND ai_assistant_threads.user_id=excluded.user_id`)
      .run(threadId,user.companyId,user.id,revision,JSON.stringify(state),expiresAt);
    db.prepare('INSERT INTO ai_assistant_turns(company_id,user_id,request_key,request_hash,response_json,access_hash,expires_at) VALUES(?,?,?,?,?,?,?)').run(user.companyId,user.id,key,requestHash,JSON.stringify(response),initialPermissions,expiresAt);
    db.exec('RELEASE ai_assistant_turn_commit');
  } catch(error) {
    db.exec('ROLLBACK TO ai_assistant_turn_commit');db.exec('RELEASE ai_assistant_turn_commit');throw error;
  }
  return response;
}
