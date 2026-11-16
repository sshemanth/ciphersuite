/** Browser-safe shared protocol. Runtime identity always comes from a verified session. */
export const CONTRACT_VERSION = 1 as const;
export const DEPARTMENTS = ['sales','support','inventory','billing','hr','analytics','security'] as const;
export type Department = typeof DEPARTMENTS[number];
export type Role = 'admin' | 'manager' | 'staff';
export interface Principal {
  tenantId: string;
  subject: string;
  role: Role;
  entitlements: Department[];
  /** Unix seconds. */
  expiresAt: number;
}
export interface SanitizedIntent {
  version: 1;
  requestId: string;
  department: Department;
  action: 'query' | 'close_deal' | 'transform';
  text: string;
  slots: Record<string,string | number | boolean>;
}
export interface DealCloseInput {
  tenantId: string;
  actorId: string;
  requestId: string;
  dealId: string;
  productId: string;
  quantity: number;
}
export const GRAPH_NODE_TYPES = ['Account','Contact','Supplier','Invoice','Ticket','Employee','Product','Deal'] as const;
export type GraphNodeType = typeof GRAPH_NODE_TYPES[number];
export const GRAPH_EDGE_TYPES = ['INFLUENCES','BUYS_FROM','SUPPLIES','HAS_DEAL','BILLED','OPENED','ASSIGNED_TO','EMPLOYS','RESERVED_FOR'] as const;
export type GraphEdgeType = typeof GRAPH_EDGE_TYPES[number];
export interface GraphReference { type: GraphNodeType; id: string }
export interface GraphNode {
  tenantId: string;
  id: string;
  type: GraphNodeType;
  properties: Record<string,string | number | boolean>;
}
export interface GraphEdge {
  tenantId: string;
  id: string;
  type: GraphEdgeType;
  from: GraphReference;
  to: GraphReference;
}
export interface GraphTraversalInput { contactId: string; maxHops?: number; limit?: number }
export interface GraphTraversalResult { accounts: GraphNode[]; paths: GraphEdge[][] }
export const NODE_DEPARTMENTS: Readonly<Record<GraphNodeType,Department>> = {
  Account:'sales',Contact:'sales',Supplier:'inventory',Invoice:'billing',Ticket:'support',
  Employee:'hr',Product:'inventory',Deal:'sales',
};
export const DEPARTMENT_LABELS: Readonly<Record<Department,string>> = {
  sales:'Sales',support:'Support',inventory:'Inventory',billing:'Billing',hr:'HR',analytics:'Analytics',security:'Security',
};
export const SANITIZED_COMMANDS = ['query records','list records','show records','department summary','find related accounts','close deal','transform data'] as const;
export const REDACTION_TOKEN = /^\[PII_(?:NAME|EMAIL|MONEY|PHONE)_\d{1,4}\]$/;
export const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
export class ContractError extends Error {
  readonly code = 'INVALID_CONTRACT';
  constructor(message: string) { super(message); this.name = 'ContractError'; }
}
function fail(message: string): never { throw new ContractError(message); }
function object(value: unknown, keys: readonly string[], required = keys): Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Expected an object.');
  const record = value as Record<string,unknown>;
  if (Object.keys(record).some(key => !keys.includes(key))) fail('Unknown contract field.');
  if (required.some(key => !Object.hasOwn(record,key))) fail('Required contract field is missing.');
  return record;
}
export function parseOpaqueId(value: unknown): string {
  if (typeof value !== 'string' || !OPAQUE_ID.test(value)) fail('Expected a bounded opaque identifier.');
  return value;
}
export function parseDepartment(value: unknown): Department {
  if (typeof value !== 'string' || !DEPARTMENTS.includes(value as Department)) fail('Unknown department.');
  return value as Department;
}
export function parsePrincipal(value: unknown): Principal {
  const row=object(value,['tenantId','subject','role','entitlements','expiresAt']);
  if (!['admin','manager','staff'].includes(String(row.role))) fail('Unknown role.');
  if (!Array.isArray(row.entitlements) || row.entitlements.length>7) fail('Invalid department entitlements.');
  const entitlements=row.entitlements.map(parseDepartment);
  if (new Set(entitlements).size!==entitlements.length) fail('Duplicate entitlements.');
  if (!Number.isSafeInteger(row.expiresAt) || Number(row.expiresAt)<0) fail('Invalid expiry.');
  return {tenantId:parseOpaqueId(row.tenantId),subject:parseOpaqueId(row.subject),role:row.role as Role,entitlements,expiresAt:Number(row.expiresAt)};
}
export function assertEntitled(principal: Principal, department: Department, minRole: Role='staff', now=Math.floor(Date.now()/1000)): void {
  const user=parsePrincipal(principal);
  const ranks: Record<Role,number>={staff:1,manager:2,admin:3};
  if (!Number.isSafeInteger(now) || user.expiresAt<=now || !user.entitlements.includes(parseDepartment(department)) || ranks[user.role]<ranks[minRole]) {
    throw new ContractError('Access denied for this department or role.');
  }
}
/** Defense in depth: callers must tokenize supplied entity names before invoking this check. */
export function assertRedactedText(value: unknown): asserts value is string {
  if (typeof value!=='string' || value.length>4000 || /[\u0000-\u001f]/.test(value)) fail('Invalid sanitized text.');
  const withoutTokens=value.replace(/\[PII_(?:NAME|EMAIL|MONEY|PHONE)_\d{1,4}\]/g,'redacted');
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(withoutTokens) || /(?:[$€£¥]|\b(?:USD|AUD|EUR|GBP)\s*)\s*[+-]?\d/i.test(withoutTokens) || /(?:\+?\d[\d ()-]{7,}\d)/.test(withoutTokens)) fail('Unredacted personal or financial text is not permitted.');
  if (/\b(?:amount|salary|price|revenue|cost|value|total|balance|invoice)\s*(?:is|of|at|=|:)?\s*[+-]?\d+(?:[.,]\d+)?\b/i.test(withoutTokens)) fail('Financial values must be redacted.');
}
export function parseSanitizedIntent(value: unknown): SanitizedIntent {
  const row=object(value,['version','requestId','department','action','text','slots']);
  if (row.version!==1 || !['query','close_deal','transform'].includes(String(row.action))) fail('Unsupported intent version or action.');
  assertRedactedText(row.text);
  if (!SANITIZED_COMMANDS.includes(row.text as typeof SANITIZED_COMMANDS[number])) fail('Intent text must be a canonical sanitized command.');
  if ((row.action==='close_deal' && row.text!=='close deal') || (row.action==='transform' && row.text!=='transform data') || (row.action==='query' && ['close deal','transform data'].includes(row.text))) fail('Intent action does not match its canonical command.');
  const slots=object(row.slots,Object.keys((row.slots??{}) as object),[]);
  if (Object.keys(slots).length>32) fail('Too many intent slots.');
  const safe: Record<string,string|number|boolean>={};
  for (const [key,slot] of Object.entries(slots)) {
    if (!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) || ['constructor','prototype','__proto__','tenantId','actorId','role','entitlements'].includes(key)) fail('Unapproved intent slot.');
    const identifierKeys=['dealId','productId','contactId','accountId','supplierId','invoiceId','ticketId','employeeId','pluginId','recordId'];
    const numericBounds: Record<string,number>={quantity:1_000_000,maxHops:4,limit:100};
    if (identifierKeys.includes(key)) {
      parseOpaqueId(slot);
    } else if (Object.hasOwn(numericBounds,key)) {
      if (!Number.isSafeInteger(slot) || Number(slot)<1 || Number(slot)>numericBounds[key]) fail('Invalid bounded numeric slot.');
    } else if (/^(?:(?:pii_)?(?:name|email|money|phone)(?:_\d{1,4})?|customerName|contactName|amount|salary|price|value|total|balance)$/i.test(key)) {
      if(typeof slot!=='string' || !REDACTION_TOKEN.test(slot)) fail('Sensitive slots must contain redaction tokens.');
    } else fail('Unapproved intent slot.');
    safe[key]=slot as string|number|boolean;
  }
  return {version:1,requestId:parseOpaqueId(row.requestId),department:parseDepartment(row.department),action:row.action as SanitizedIntent['action'],text:row.text,slots:safe};
}
export function parseDealCloseInput(value: unknown): DealCloseInput {
  const row=object(value,['tenantId','actorId','requestId','dealId','productId','quantity']);
  if (!Number.isSafeInteger(row.quantity) || Number(row.quantity)<1 || Number(row.quantity)>1_000_000) fail('Quantity must be an integer between 1 and 1000000.');
  return {tenantId:parseOpaqueId(row.tenantId),actorId:parseOpaqueId(row.actorId),requestId:parseOpaqueId(row.requestId),dealId:parseOpaqueId(row.dealId),productId:parseOpaqueId(row.productId),quantity:Number(row.quantity)};
}
function nodeType(value: unknown): GraphNodeType {
  if (!GRAPH_NODE_TYPES.includes(value as GraphNodeType)) fail('Unknown graph node type.');
  return value as GraphNodeType;
}
function reference(value: unknown): GraphReference {
  const row=object(value,['type','id']);
  return {type:nodeType(row.type),id:parseOpaqueId(row.id)};
}
export function parseGraphNode(value: unknown): GraphNode {
  const row=object(value,['tenantId','id','type','properties']);
  const properties=object(row.properties,Object.keys((row.properties??{}) as object),[]);
  if (Object.keys(properties).length>32) fail('Too many graph properties.');
  const safe:Record<string,string|number|boolean>={};
  for (const [key,v] of Object.entries(properties)) {
    if (!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) || ['id','tenantId','company_id','type','constructor','prototype'].includes(key)) fail('Reserved graph property.');
    if (typeof v==='string') { if (v.length>2000) fail('Graph property is oversized.'); assertRedactedText(v); }
    else if (typeof v==='number') {if (!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER) fail('Invalid graph number.');}
    else if (typeof v!=='boolean') fail('Graph properties must be scalar values.');
    safe[key]=v as string|number|boolean;
  }
  return {tenantId:parseOpaqueId(row.tenantId),id:parseOpaqueId(row.id),type:nodeType(row.type),properties:safe};
}
export function parseGraphEdge(value: unknown): GraphEdge {
  const row=object(value,['tenantId','id','type','from','to']);
  if (!GRAPH_EDGE_TYPES.includes(row.type as GraphEdgeType)) fail('Unknown graph edge type.');
  return {tenantId:parseOpaqueId(row.tenantId),id:parseOpaqueId(row.id),type:row.type as GraphEdgeType,from:reference(row.from),to:reference(row.to)};
}
export function parseGraphTraversal(value: unknown): GraphTraversalInput {
  const row=object(value,['contactId','maxHops','limit'],['contactId']);
  const maxHops=row.maxHops??4; const limit=row.limit??25;
  if (!Number.isSafeInteger(maxHops)||Number(maxHops)<1||Number(maxHops)>4||!Number.isSafeInteger(limit)||Number(limit)<1||Number(limit)>100) fail('Traversal bounds are invalid.');
  return {contactId:parseOpaqueId(row.contactId),maxHops:Number(maxHops),limit:Number(limit)};
}

export const DEPARTMENT_ENTITIES: Readonly<Record<Department,readonly string[]>> = {
  sales:['accounts','contacts','deals'],support:['tickets'],inventory:['products','suppliers','reservations'],
  billing:['invoices'],hr:['employees'],analytics:['metrics'],security:['audit-events','policies'],
};
export interface DepartmentResource {
  department: Department;
  entity: string;
  id: string;
  fields: Record<string,string|number|boolean>;
}
export interface JsonRpcRequest<T=unknown> { jsonrpc:'2.0'; id:string|number; method:string; params:T }
export interface JsonRpcSuccess<T=unknown> { jsonrpc:'2.0'; id:string|number; result:T }
export interface JsonRpcFailure { jsonrpc:'2.0'; id:string|number|null; error:{code:number;message:string} }
export type JsonRpcResponse<T=unknown> = JsonRpcSuccess<T>|JsonRpcFailure;
export const RPC_METHODS = ['department.list','intent.submit','graph.traverse','graph.upsertNode','graph.upsertEdge','workflow.closeDeal','sandbox.transform','graph.linkNodes','graph.findInfluencedAccountsSharingSupplier','graph.closeDeal','graph.restoreDeal'] as const;
export type RpcMethod = typeof RPC_METHODS[number];
export function parseJsonRpcRequest(value: unknown): JsonRpcRequest {
  const row=object(value,['jsonrpc','id','method','params']);
  if (row.jsonrpc!=='2.0' || !(typeof row.id==='string'&&row.id.length>0&&row.id.length<=128 || typeof row.id==='number'&&Number.isSafeInteger(row.id)) || !RPC_METHODS.includes(row.method as RpcMethod)) fail('Invalid JSON-RPC envelope or method.');
  return {jsonrpc:'2.0',id:row.id as string|number,method:row.method as string,params:row.params};
}

export interface DepartmentListInput { department:Department; limit?:number; cursor?:string }
export function parseDepartmentList(value:unknown):DepartmentListInput {
  const row=object(value,['department','limit','cursor'],['department']);
  const limit=row.limit??25;
  if(!Number.isSafeInteger(limit)||Number(limit)<1||Number(limit)>100) fail('Invalid record limit.');
  return {department:parseDepartment(row.department),limit:Number(limit),...(row.cursor===undefined?{}:{cursor:parseOpaqueId(row.cursor)})};
}
export function parseDepartmentResource(value:unknown):DepartmentResource {
  const row=object(value,['department','entity','id','fields']);const department=parseDepartment(row.department);
  if(!DEPARTMENT_ENTITIES[department].includes(String(row.entity))) fail('Entity does not belong to the selected department.');
  const fields=object(row.fields,Object.keys((row.fields??{}) as object),[]);
  if(Object.keys(fields).length>64) fail('Too many resource fields.');
  const safe:Record<string,string|number|boolean>={};
  for(const [key,v] of Object.entries(fields)) {
    if(!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key)||['constructor','prototype','__proto__'].includes(key)) fail('Invalid resource field.');
    if(typeof v==='string') {if(v.length>2000) fail('Resource field is oversized.');assertRedactedText(v);}
    else if(typeof v==='number') {if(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER) fail('Invalid resource number.');}
    else if(typeof v!=='boolean') fail('Resource fields must be scalar values.');
    safe[key]=v as string|number|boolean;
  }
  return {department,entity:String(row.entity),id:parseOpaqueId(row.id),fields:safe};
}
export interface GraphDealCloseResult {dealId:string;requestId:string;originalStage:string;status:'Won'}
export interface GraphDealRestoreResult {dealId:string;requestId:string;compensated:true}

/** Public graph RPC parameters omit tenant identity and arbitrary property maps. */
export const GRAPH_EDGE_ENDPOINTS = {
  INFLUENCES:['Contact','Account'],BUYS_FROM:['Account','Supplier'],SUPPLIES:['Supplier','Product'],
  HAS_DEAL:['Account','Deal'],BILLED:['Account','Invoice'],OPENED:['Account','Ticket'],
  ASSIGNED_TO:['Ticket','Employee'],EMPLOYS:['Account','Employee'],RESERVED_FOR:['Product','Deal'],
} as const satisfies Record<GraphEdgeType,readonly [GraphNodeType,GraphNodeType]>;
export const GRAPH_STATUSES = ['Lead','Open','Qualified','Proposal','Negotiation','Won','Lost','active','inactive','open','closed','pending','paid','void'] as const;
export type GraphStatus = typeof GRAPH_STATUSES[number];
export interface GraphUpsertParams extends GraphReference {status?:GraphStatus}
export interface GraphLinkParams {type:GraphEdgeType;from:GraphReference;to:GraphReference}
export interface GraphTraversalParams {contactId:string;limit?:number}
export interface GraphMutationParams {dealId:string;requestId:string}
export function parseGraphReference(value:unknown):GraphReference {return reference(value);}
export function parseGraphUpsertParams(value:unknown):GraphUpsertParams {
  const row=object(value,['type','id','status'],['type','id']);const ref=reference({type:row.type,id:row.id});
  if(row.status!==undefined && !GRAPH_STATUSES.includes(row.status as GraphStatus)) fail('Invalid graph status.');
  return {...ref,...(row.status===undefined?{}:{status:row.status as GraphStatus})};
}
export function parseGraphLinkParams(value:unknown):GraphLinkParams {
  const row=object(value,['type','from','to']);
  if(!GRAPH_EDGE_TYPES.includes(row.type as GraphEdgeType)) fail('Unknown graph edge type.');
  const type=row.type as GraphEdgeType;const from=reference(row.from);const to=reference(row.to);
  if(from.type!==GRAPH_EDGE_ENDPOINTS[type][0]||to.type!==GRAPH_EDGE_ENDPOINTS[type][1]) fail('Graph relationship endpoints do not match its schema.');
  return {type,from,to};
}
export function parseGraphTraversalParams(value:unknown):GraphTraversalParams {
  const row=object(value,['contactId','limit'],['contactId']);const limit=row.limit??25;
  if(!Number.isSafeInteger(limit)||Number(limit)<1||Number(limit)>100) fail('Traversal limit must be between 1 and 100.');
  return {contactId:parseOpaqueId(row.contactId),limit:Number(limit)};
}
export function parseGraphMutationParams(value:unknown):GraphMutationParams {
  const row=object(value,['dealId','requestId']);
  return {dealId:parseOpaqueId(row.dealId),requestId:parseOpaqueId(row.requestId)};
}
export const GRAPH_RPC_METHODS = ['graph.upsertNode','graph.linkNodes','graph.findInfluencedAccountsSharingSupplier','graph.closeDeal','graph.restoreDeal'] as const;
export type GraphRpcMethod = typeof GRAPH_RPC_METHODS[number];
export function parseGraphRpcParams(method:GraphRpcMethod,value:unknown):GraphUpsertParams|GraphLinkParams|GraphTraversalParams|GraphMutationParams {
  switch(method) {
    case 'graph.upsertNode':return parseGraphUpsertParams(value);
    case 'graph.linkNodes':return parseGraphLinkParams(value);
    case 'graph.findInfluencedAccountsSharingSupplier':return parseGraphTraversalParams(value);
    case 'graph.closeDeal':case 'graph.restoreDeal':return parseGraphMutationParams(value);
    default:fail('Unknown graph RPC method.');
  }
}
export function parseGraphRpcRequest(value:unknown):JsonRpcRequest<ReturnType<typeof parseGraphRpcParams>> {
  const request=parseJsonRpcRequest(value);
  if(!GRAPH_RPC_METHODS.includes(request.method as GraphRpcMethod)) fail('Unknown graph RPC method.');
  return {...request,params:parseGraphRpcParams(request.method as GraphRpcMethod,request.params)};
}
