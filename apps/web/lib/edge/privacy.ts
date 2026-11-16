import { parseSanitizedIntent, parseOpaqueId, type Department, type SanitizedIntent } from '../../../../packages/contracts/src/index';

export interface EdgeInput {
  raw:string;department:Department;requestId:string;entityNames?:string[];
  dealId?:string;productId?:string;quantity?:number;contactId?:string;
}
export interface EdgeResult {
  intent:SanitizedIntent;
  redactionCounts:{name:number;email:number;money:number;phone:number};
  parserMs:number;
  runtime:'wasm'|'webgpu';
}
/** Client-memory only. Deliberately no serialization or persistence method. */
export class LocalRedactionVault {
  #values=new Map<string,string>();
  save(token:string,value:string) {this.#values.set(token,value);}
  resolve(token:string):string|undefined {return this.#values.get(token);}
  clear() {this.#values.clear();}
}
export function hashWord(word:string):number {
  let hash=0x811c9dc5;for(const char of word)hash=Math.imul(hash^char.charCodeAt(0),0x01000193);return hash|0;
}
function redactLocally(raw:string,names:string[],vault:LocalRedactionVault) {
  const counts={name:0,email:0,money:0,phone:0};
  const token=(kind:keyof typeof counts,value:string)=>{
    const key=`[PII_${kind.toUpperCase()}_${++counts[kind]}]`;vault.save(key,value);return key;
  };
  let safe=raw.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,value=>token('email',value));
  safe=safe.replace(/(?:[$€£¥]|\b(?:USD|AUD|EUR|GBP)\s*)\s*[+-]?\d[\d,]*(?:\.\d+)?/gi,value=>token('money',value));
  safe=safe.replace(/\b(?:amount|salary|price|revenue|cost|value|total|balance)\s*(?:is|of|at|=|:)?\s*[+-]?\d[\d,]*(?:\.\d+)?/gi,value=>token('money',value));
  safe=safe.replace(/\+?\d[\d ()-]{7,}\d/g,value=>token('phone',value));
  for(const name of names.filter(Boolean).sort((a,b)=>b.length-a.length)) {
    safe=safe.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),value=>token('name',value));
  }
  return {safe,counts};
}
/** Unknown prose is discarded, never forwarded. Canonical commands are the only egress text. */
export function parseLocalIntent(input:EdgeInput,classify:(wordHash:number)=>number,vault:LocalRedactionVault,runtime:'wasm'|'webgpu'='wasm'):EdgeResult {
  const started=performance.now();
  if(typeof input.raw!=='string'||!input.raw.trim()||input.raw.length>4000)throw new Error('Enter a request of 1–4000 characters.');
  const names=input.entityNames??[];
  if(names.length>30||names.some(name=>typeof name!=='string'||name.length>200))throw new Error('Local name references exceed the permitted bounds.');
  vault.clear();const redacted=redactLocally(input.raw,names,vault);
  const first=input.raw.trim().toLowerCase().split(/\s+/)[0];
  const aliases:Record<string,string>={close:'close',finalize:'close',win:'close',transform:'transform',normalize:'transform',query:'query',list:'query',show:'query',summarize:'query',find:'query',count:'query',what:'query',which:'query',search:'query'};
  const canonical=aliases[first];if(!canonical)throw new Error('Start with show, list, summarize, find, close, or transform. Unknown commands remain local.');
  const code=classify(hashWord(canonical));
  const action:SanitizedIntent['action']=code===1?'close_deal':code===2?'transform':'query';
  const slots:Record<string,string|number|boolean>={};
  for(const [kind,count] of Object.entries(redacted.counts))for(let i=1;i<=count;i++)slots[`pii_${kind}_${i}`]=`[PII_${kind.toUpperCase()}_${i}]`;
  let text='query records';
  if(action==='close_deal') {
    if(input.department!=='sales')throw new Error('Close deals from the Sales department.');
    slots.dealId=parseOpaqueId(input.dealId);slots.productId=parseOpaqueId(input.productId);slots.quantity=input.quantity!;
    text='close deal';
  } else if(action==='transform') text='transform data';
  else if(input.contactId) {slots.contactId=parseOpaqueId(input.contactId);slots.maxHops=4;slots.limit=25;text='find related accounts';}
  else if(first==='list')text='list records';
  else if(first==='show')text='show records';
  else if(first==='summarize'||first==='count')text='department summary';
  const intent=parseSanitizedIntent({version:1,requestId:parseOpaqueId(input.requestId),department:input.department,action,text,slots});
  return {intent,redactionCounts:redacted.counts,parserMs:performance.now()-started,runtime};
}
