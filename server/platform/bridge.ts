import fs from 'node:fs';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEPARTMENTS, parseDealCloseInput, parseDepartment, type DealCloseInput, type Department, type Principal, type Role } from '../../packages/contracts/src/index.js';
import { signPrincipalToken, verifyPrincipalToken } from '../../packages/contracts/src/node.js';
import type { ModuleKey, UserProfile } from '../../src/types/bizsuite';
import { createId } from '../db';
import { computeInvoiceAmounts, recordAuditLog } from '../domainServices';
import { PolicyGateError } from '../execution/policyGate';

export const DEPARTMENT_MODULES:Record<Department,ModuleKey[]>={sales:['crm','projects'],support:['support'],inventory:['inventory'],billing:['finance'],hr:['hr','recruitment'],analytics:['analytics'],security:['automation']};
export function ensurePlatformSchema(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS platform_company_settings (
    company_id TEXT PRIMARY KEY REFERENCES companies(id), departments TEXT NOT NULL,
    tax_rate_pct REAL CHECK(tax_rate_pct>=0 AND tax_rate_pct<=100));
    CREATE TABLE IF NOT EXISTS platform_activity_records (
      company_id TEXT NOT NULL REFERENCES companies(id), request_id TEXT NOT NULL, operation TEXT NOT NULL,
      actor_id TEXT NOT NULL, input_hash TEXT NOT NULL, result_json TEXT NOT NULL, private_json TEXT NOT NULL,
      created_at TEXT NOT NULL, PRIMARY KEY(company_id,request_id,operation));`);
}
function settings(db:DatabaseSync,companyId:string) {
  const row=db.prepare('SELECT departments,tax_rate_pct FROM platform_company_settings WHERE company_id=?').get(companyId) as {departments:string;tax_rate_pct:number|null}|undefined;
  return {departments:row?JSON.parse(row.departments) as Department[]:[...DEPARTMENTS],taxRatePct:row?.tax_rate_pct??null};
}
/** Company selection can only narrow existing user privileges. Administrators do not bypass selection. */
export function gateLegacyModules(db:DatabaseSync,companyId:string,modules:ModuleKey[]):ModuleKey[] {
  const selected=settings(db,companyId).departments;
  const allowed=new Set(selected.flatMap(dept=>DEPARTMENT_MODULES[dept]));
  if(selected.length) allowed.add('assistant');
  return modules.filter(module=>allowed.has(module));
}
export function effectiveDepartments(db:DatabaseSync,user:UserProfile):Department[] {
  // External vertical roles never receive internal platform departments.
  if (!['admin','manager','staff'].includes(user.role)) return [];
  const selected=settings(db,user.companyId).departments;
  return selected.filter(dept=>dept==='security' ? user.role==='admin' : DEPARTMENT_MODULES[dept].some(module=>user.allowedModules.includes(module)));
}
export function platformConfiguration(db:DatabaseSync,user:UserProfile) {
  return {...settings(db,user.companyId),effectiveDepartments:effectiveDepartments(db,user)};
}
export function configurePlatform(db:DatabaseSync,user:UserProfile,raw:unknown) {
  if(user.role!=='admin') throw new PolicyGateError('Only administrators can select company departments.');
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) throw new PolicyGateError('Provide a department selection.',400);
  const input=raw as Record<string,unknown>;
  if(Object.keys(input).some(k=>!['departments','taxRatePct'].includes(k))||!Array.isArray(input.departments)||input.departments.length>7) throw new PolicyGateError('Invalid department selection.',400);
  let departments:Department[];
  try {departments=input.departments.map(parseDepartment);} catch {throw new PolicyGateError('Unknown department.',400);}
  if(new Set(departments).size!==departments.length) throw new PolicyGateError('Department selection contains duplicates.',400);
  const tax=input.taxRatePct===undefined?settings(db,user.companyId).taxRatePct:input.taxRatePct;
  if(tax!==null && (typeof tax!=='number'||!Number.isFinite(tax)||tax<0||tax>100)) throw new PolicyGateError('Tax rate must be a number from 0 to 100, or null.',400);
  db.prepare(`INSERT INTO platform_company_settings(company_id,departments,tax_rate_pct) VALUES(?,?,?)
    ON CONFLICT(company_id) DO UPDATE SET departments=excluded.departments,tax_rate_pct=excluded.tax_rate_pct`).run(user.companyId,JSON.stringify(departments),tax as number|null);
  recordAuditLog(db,{companyId:user.companyId,actorUserId:user.id,actorName:user.fullName,actorRole:user.role,action:'platform_configuration',moduleKey:'assistant',summary:`Selected departments: ${departments.join(', ')||'none'}`});
  return platformConfiguration(db,user);
}
export function signingKey():Buffer {
  const file=process.env.PLATFORM_SIGNING_KEY_FILE;
  if(!file) throw new PolicyGateError('The autonomous platform signing key is not configured.',503);
  const key=fs.readFileSync(file);
  if(key.length<32) throw new PolicyGateError('The autonomous platform signing key is invalid.',503);
  return key;
}
export function verifyPlatformGateway(cookie:unknown,time:unknown,proof:unknown):void {
  if(typeof cookie!=='string'||typeof time!=='string'||!/^\d{10}$/.test(time)||typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof)||Math.abs(Math.floor(Date.now()/1000)-Number(time))>30) throw new PolicyGateError('Gateway authentication required.',401);
  const expected=crypto.createHmac('sha256',signingKey()).update(`${time}\n${cookie}`).digest();
  if(!crypto.timingSafeEqual(expected,Buffer.from(proof,'hex'))) throw new PolicyGateError('Gateway authentication failed.',401);
}
export function platformSession(db:DatabaseSync,user:UserProfile) {
  if (!['admin','manager','staff'].includes(user.role)) throw new PolicyGateError('The autonomous workspace is limited to internal roles.',403);
  const role: Role = user.role === 'admin' || user.role === 'manager' ? user.role : 'staff';
  const principal:Principal={tenantId:user.companyId,subject:user.id,role,entitlements:effectiveDepartments(db,user),expiresAt:Math.floor(Date.now()/1000)+300};
  return {principal,token:signPrincipalToken(principal,signingKey())};
}
export function verifyPlatformBearer(header:unknown):Principal {
  if(typeof header!=='string'||!header.startsWith('Bearer ')) throw new PolicyGateError('Service authentication required.',401);
  try {return verifyPrincipalToken(header.slice(7),signingKey());} catch(error) {
    if(error instanceof PolicyGateError) throw error;
    throw new PolicyGateError('Service authentication failed.',401);
  }
}
export function livePlatformUser(db:DatabaseSync,principal:Principal):UserProfile {
  const row=db.prepare('SELECT * FROM users WHERE id=? AND company_id=?').get(principal.subject,principal.tenantId) as Record<string,string>|undefined;
  if(!row) throw new PolicyGateError('The workflow actor is no longer available.');
  return {id:row.id,companyId:row.company_id,fullName:row.full_name,email:row.email,role:row.role as UserProfile['role'],allowedModules:gateLegacyModules(db,row.company_id,JSON.parse(row.allowed_modules)),createdAt:row.created_at};
}
export function platformRecords(db:DatabaseSync,user:UserProfile,department:Department) {
  if(!effectiveDepartments(db,user).includes(department)) throw new PolicyGateError('The selected department is unavailable.');
  const queries:Record<Department,string>={
    sales:"SELECT id,'deal' AS kind,stage AS status FROM crm_deals WHERE company_id=? ORDER BY id LIMIT 100",
    support:"SELECT id,'ticket' AS kind,status FROM sup_tickets WHERE company_id=? ORDER BY id LIMIT 100",
    inventory:"SELECT id,'product' AS kind,CASE WHEN stock_qty<=reorder_level THEN 'low_stock' ELSE 'in_stock' END AS status FROM inv_products WHERE company_id=? ORDER BY id LIMIT 100",
    billing:"SELECT id,'invoice' AS kind,status FROM fin_invoices WHERE company_id=? ORDER BY id LIMIT 100",
    hr:"SELECT id,'employee' AS kind,status FROM hr_employees WHERE company_id=? ORDER BY id LIMIT 100",
    analytics:"SELECT module_key AS id,'activity_count' AS kind,CAST(count(*) AS TEXT) AS status FROM audit_logs WHERE company_id=? AND module_key IN (SELECT value FROM json_each(?)) GROUP BY module_key ORDER BY module_key LIMIT 100",
    security:"SELECT id,'audit_event' AS kind,action AS status FROM audit_logs WHERE company_id=? ORDER BY created_at DESC LIMIT 100",
  };
  // No names, email addresses, invoice amounts or customer titles cross this boundary.
  const permittedStatuses=new Set(['Lead','Qualified','Proposal','Negotiation','Won','Lost','open','closed','pending','resolved','in_progress','active','inactive','on_leave','sent','draft','paid','overdue','low_stock','in_stock','login','logout','login_failed','create','update','delete']);
  const bindings=department==='analytics'?[user.companyId,JSON.stringify(user.allowedModules)]:[user.companyId];
  const records=db.prepare(queries[department]).all(...bindings).map(record=>({id:String(record.id),kind:String(record.kind),status:permittedStatuses.has(String(record.status)) || (department==='analytics' && /^\d+$/.test(String(record.status))) ? String(record.status) : 'recorded'}));
  return {department,records};
}

type ActivityRecord={actor_id:string;input_hash:string;result_json:string;private_json:string};
const inverse:Record<string,string>={reserveInventory:'releaseInventory',markDealWon:'restoreDeal',createInvoice:'voidInvoice',notify:'deleteNotification'};
const forwards=new Set(Object.keys(inverse));const backwards=new Set(Object.values(inverse));
function loadActivity(db:DatabaseSync,input:DealCloseInput,operation:string):ActivityRecord|undefined {
  return db.prepare('SELECT actor_id,input_hash,result_json,private_json FROM platform_activity_records WHERE company_id=? AND request_id=? AND operation=?').get(input.tenantId,input.requestId,operation) as ActivityRecord|undefined;
}
export function runPlatformActivity(db:DatabaseSync,principal:Principal,raw:unknown) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['operation','input'].includes(k))) throw new PolicyGateError('Invalid activity request.',400);
  const request=raw as {operation:string;input:unknown};let input:DealCloseInput;
  try {input=parseDealCloseInput(request.input);} catch {throw new PolicyGateError('Invalid deal-close input.',400);}
  if(principal.tenantId!==input.tenantId||principal.subject!==input.actorId) throw new PolicyGateError('Activity identity does not match the authenticated principal.');
  const operation=request.operation;
  if(!forwards.has(operation)&&!backwards.has(operation)) throw new PolicyGateError('Unknown activity operation.',400);
  const hash=crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
  // Bind the entire saga to one actor and input, including compensation tombstones.
  const bound=db.prepare('SELECT actor_id,input_hash FROM platform_activity_records WHERE company_id=? AND request_id=? LIMIT 1').get(input.tenantId,input.requestId) as ActivityRecord|undefined;
  if(bound && (bound.actor_id!==input.actorId||bound.input_hash!==hash)) throw new PolicyGateError('Workflow request ID is already bound to another input.',409);
  const existing=loadActivity(db,input,operation);
  let user:UserProfile|undefined;
  if(forwards.has(operation)) {
    user=livePlatformUser(db,principal);
    const entitlements=effectiveDepartments(db,user);
    if(user.role==='staff'||!['sales','inventory','billing'].every(dept=>entitlements.includes(dept as Department))) throw new PolicyGateError('Deal closing requires Manager access to Sales, Inventory and Billing.');
    if(loadActivity(db,input,inverse[operation])) throw new PolicyGateError('This activity has already been compensated.',409);
  }
  // Compensations are restricted to the original signed actor/request. They remain possible after revocation.
  if(existing) return JSON.parse(existing.result_json) as Record<string,unknown>;
  db.exec('SAVEPOINT platform_activity');
  try {
    let result:Record<string,unknown>={};let privateState:Record<string,unknown>={};
    const reservation=loadActivity(db,input,'reserveInventory');
    const reserved=reservation?JSON.parse(reservation.private_json) as Record<string,unknown>:undefined;
    if(forwards.has(operation) && operation!=='reserveInventory' && !reservation) throw new PolicyGateError('Reserve inventory before progressing the workflow.',409);
    switch(operation) {
      case 'reserveInventory': {
        if(settings(db,input.tenantId).taxRatePct===null) throw new PolicyGateError('Configure your company’s billing tax rate before closing a deal.',409);
        const deal=db.prepare('SELECT id,stage,value,account_name FROM crm_deals WHERE id=? AND company_id=?').get(input.dealId,input.tenantId) as {id:string;stage:string;value:number;account_name:string}|undefined;
        if(!deal||['Won','Lost'].includes(deal.stage)) throw new PolicyGateError('Choose an open deal owned by your company.',409);
        if(!Number.isFinite(deal.value)||deal.value<0) throw new PolicyGateError('The deal has an invalid billing value.',409);
        const product=db.prepare('SELECT stock_qty,name FROM inv_products WHERE id=? AND company_id=?').get(input.productId,input.tenantId) as {stock_qty:number;name:string}|undefined;
        if(!product||product.stock_qty<input.quantity) throw new PolicyGateError('The selected product is unavailable or has insufficient stock.',409);
        const updated=db.prepare('UPDATE inv_products SET stock_qty=stock_qty-? WHERE id=? AND company_id=? AND stock_qty>=?').run(input.quantity,input.productId,input.tenantId,input.quantity);
        if(updated.changes!==1) throw new PolicyGateError('Inventory changed; retry the workflow.',409);
        db.prepare('INSERT INTO inv_stock_movements(id,company_id,product_id,product_name,delta_qty,reason,created_at) VALUES(?,?,?,?,?,?,?)').run(createId('mov'),input.tenantId,input.productId,product.name,-input.quantity,`Workflow reservation ${input.requestId}`,new Date().toISOString());
        const currency=db.prepare('SELECT currency FROM ai_business_settings WHERE company_id=?').get(input.tenantId) as {currency:string}|undefined;
        if(!currency) throw new PolicyGateError('Configure your business currency before closing a deal.',409);
        privateState={originalStage:deal.stage,dealValue:deal.value,clientName:deal.account_name,taxRatePct:settings(db,input.tenantId).taxRatePct,currency:currency.currency};
        result={reservationId:input.requestId,productId:input.productId,quantity:input.quantity,dealId:input.dealId,dealStage:deal.stage};break;
      }
      case 'releaseInventory': {
        if(reservation) {
          const updated=db.prepare('UPDATE inv_products SET stock_qty=stock_qty+? WHERE id=? AND company_id=?').run(input.quantity,input.productId,input.tenantId);
          if(updated.changes!==1) throw new PolicyGateError('Reserved product no longer exists; manual inventory reconciliation is required.',409);
          const product=db.prepare('SELECT name FROM inv_products WHERE id=? AND company_id=?').get(input.productId,input.tenantId) as {name:string};
          db.prepare('INSERT INTO inv_stock_movements(id,company_id,product_id,product_name,delta_qty,reason,created_at) VALUES(?,?,?,?,?,?,?)').run(createId('mov'),input.tenantId,input.productId,product.name,input.quantity,`Workflow compensation ${input.requestId}`,new Date().toISOString());
        }
        result={released:true};break;
      }
      case 'markDealWon': {
        // Only one saga may own the stage transition for a deal.
        const occupied=db.prepare("SELECT request_id FROM platform_activity_records WHERE company_id=? AND operation='markDealWon' AND json_extract(result_json,'$.dealId')=? AND NOT EXISTS(SELECT 1 FROM platform_activity_records r WHERE r.company_id=platform_activity_records.company_id AND r.request_id=platform_activity_records.request_id AND r.operation='restoreDeal') LIMIT 1").get(input.tenantId,input.dealId);
        if(occupied) throw new PolicyGateError('Another workflow already closed this deal.',409);
        const changed=db.prepare('UPDATE crm_deals SET stage=? WHERE id=? AND company_id=? AND stage=?').run('Won',input.dealId,input.tenantId,String(reserved!.originalStage));
        if(changed.changes!==1) throw new PolicyGateError('The deal stage changed after reservation.',409);
        privateState={originalStage:reserved!.originalStage};result={dealId:input.dealId,status:'Won',previousStage:reserved!.originalStage};break;
      }
      case 'restoreDeal': {
        const forward=loadActivity(db,input,'markDealWon');
        if(forward) {
          const prior=JSON.parse(forward.private_json) as {originalStage:string};
          const changed=db.prepare("UPDATE crm_deals SET stage=? WHERE id=? AND company_id=? AND stage='Won'").run(prior.originalStage,input.dealId,input.tenantId);
          if(changed.changes!==1) throw new PolicyGateError('Deal changed after workflow mutation; manual reconciliation is required.',409);
        }
        result={restored:true};break;
      }
      case 'createInvoice': {
        if(!loadActivity(db,input,'markDealWon')) throw new PolicyGateError('Close the deal before billing.',409);
        const invoiceId=createId('inv');
        // Explicit business policy: a recorded invoice with payment due in 30 days. No external message is sent.
        const dueDate=new Date(Date.now()+30*86400_000).toISOString().slice(0,10);
        const amounts=computeInvoiceAmounts(Number(reserved!.dealValue),Number(reserved!.taxRatePct),dueDate,'sent');
        const invoiceNumber=`AI-${crypto.createHash('sha256').update(`${input.tenantId}:${input.requestId}`).digest('hex').slice(0,20).toUpperCase()}`;
        db.prepare('INSERT INTO fin_invoices(id,company_id,invoice_number,client_name,net_amount,tax_rate_pct,tax_amount,total_amount,due_date,status) VALUES(?,?,?,?,?,?,?,?,?,?)').run(invoiceId,input.tenantId,invoiceNumber,String(reserved!.clientName),amounts.net_amount,Number(reserved!.taxRatePct),amounts.tax_amount,amounts.total_amount,dueDate,amounts.status);
        privateState={invoiceId};result={invoiceId,status:amounts.status,currency:reserved!.currency};break;
      }
      case 'voidInvoice': {
        const forward=loadActivity(db,input,'createInvoice');
        if(forward) {
          const {invoiceId}=JSON.parse(forward.private_json) as {invoiceId:string};
          const row=db.prepare('SELECT status FROM fin_invoices WHERE id=? AND company_id=?').get(invoiceId,input.tenantId) as {status:string}|undefined;
          if(row && row.status!=='sent') throw new PolicyGateError('Invoice changed or was settled; manual billing reconciliation is required.',409);
          if(row) db.prepare('DELETE FROM fin_invoices WHERE id=? AND company_id=?').run(invoiceId,input.tenantId);
        }
        result={voided:true};break;
      }
      case 'notify': {
        if(!loadActivity(db,input,'createInvoice')) throw new PolicyGateError('Record the invoice before completion notification.',409);
        const notificationId=createId('not');
        db.prepare('INSERT INTO notifications(id,company_id,user_id,title,message,module_key,is_read,created_at) VALUES(?,?,?,?,?,?,0,?)').run(notificationId,input.tenantId,input.actorId,'Deal workflow completed',`Deal ${input.dealId} closed; inventory reserved and invoice recorded.`,'crm',new Date().toISOString());
        privateState={notificationId};result={notificationId};break;
      }
      case 'deleteNotification': {
        const forward=loadActivity(db,input,'notify');
        if(forward) db.prepare('DELETE FROM notifications WHERE id=? AND company_id=? AND user_id=?').run(String(JSON.parse(forward.private_json).notificationId),input.tenantId,input.actorId);
        result={deleted:true};break;
      }
    }
    db.prepare('INSERT INTO platform_activity_records(company_id,request_id,operation,actor_id,input_hash,result_json,private_json,created_at) VALUES(?,?,?,?,?,?,?,?)').run(input.tenantId,input.requestId,operation,input.actorId,hash,JSON.stringify(result),JSON.stringify(privateState),new Date().toISOString());
    // Audit contains opaque IDs only. Private billing snapshots stay inside the ERP data boundary.
    db.prepare('INSERT INTO audit_logs(id,company_id,actor_user_id,actor_name,actor_role,action,module_key,entity_key,target_id,summary,ip_address,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(createId('aud'),input.tenantId,input.actorId,input.actorId,user?.role??'workflow',operation,operation.includes('Invoice')?'finance':'crm','workflows',input.requestId,`${operation} ${input.requestId}`,'',new Date().toISOString());
    db.exec('RELEASE platform_activity');return result;
  } catch(error) {db.exec('ROLLBACK TO platform_activity');db.exec('RELEASE platform_activity');throw error;}
}
