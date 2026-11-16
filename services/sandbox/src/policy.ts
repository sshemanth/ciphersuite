import { isIP } from 'node:net';
export const MAX_PLUGIN_BYTES=1024*1024;
export const MAX_INPUT_BYTES=64*1024;
export interface SandboxLimits {maxPages:number;timeoutMs:number;allowedHosts:string[]}
export const DEFAULT_LIMITS:Readonly<SandboxLimits>=Object.freeze({maxPages:32,timeoutMs:1000,allowedHosts:[]});
export class SandboxPolicyError extends Error {constructor(message:string){super(message);this.name='SandboxPolicyError';}}

export function validateLimits(value:SandboxLimits):SandboxLimits {
  if(!Number.isInteger(value.maxPages)||value.maxPages<1||value.maxPages>256 || !Number.isInteger(value.timeoutMs)||value.timeoutMs<10||value.timeoutMs>5000) throw new SandboxPolicyError('Invalid sandbox resource limits.');
  if(!Array.isArray(value.allowedHosts)||value.allowedHosts.length>10) throw new SandboxPolicyError('Invalid network policy.');
  for(const host of value.allowedHosts) {
    if(typeof host!=='string'||host.length>253||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(host)||isIP(host)||/\b(?:localhost|local|internal|metadata)\b/i.test(host)) throw new SandboxPolicyError('HTTP hosts must be explicit public DNS names without wildcards.');
  }
  return {...value,allowedHosts:[...new Set(value.allowedHosts.map(host=>host.toLowerCase()))]};
}

function readUnsigned(bytes:Uint8Array,offset:{value:number}):number {
  let value=0;let shift=0;
  for(let i=0;i<5;i++) {
    if(offset.value>=bytes.length) throw new SandboxPolicyError('Malformed WebAssembly.');
    const byte=bytes[offset.value++];value+=(byte&127)*2**shift;
    if(!(byte&128))return value;
    shift+=7;
  }
  throw new SandboxPolicyError('Malformed WebAssembly integer.');
}
/** Inspect declared guest memories; Extism's own memory is independently capped by maxPages. */
function inspectGuestMemories(bytes:Uint8Array,maxPages:number) {
  const cursor={value:8};
  while(cursor.value<bytes.length) {
    const id=bytes[cursor.value++];const length=readUnsigned(bytes,cursor);const end=cursor.value+length;
    if(end>bytes.length) throw new SandboxPolicyError('Malformed WebAssembly section.');
    if(id===5) {
      const count=readUnsigned(bytes,cursor);if(count>1)throw new SandboxPolicyError('Multiple guest memories are not allowed.');
      for(let index=0;index<count;index++) {
        const flags=readUnsigned(bytes,cursor);
        if(flags!==1)throw new SandboxPolicyError('Guest memory requires a fixed upper bound; shared and memory64 are not allowed.');
        const initial=readUnsigned(bytes,cursor);const maximum=readUnsigned(bytes,cursor);
        if(initial>maximum||maximum>maxPages)throw new SandboxPolicyError('Guest memory exceeds its resource budget.');
      }
    }
    cursor.value=end;
  }
}
export function validatePlugin(bytes:Uint8Array,limits:SandboxLimits=DEFAULT_LIMITS):WebAssembly.Module {
  validateLimits(limits);
  if(bytes.byteLength<8||bytes.byteLength>MAX_PLUGIN_BYTES)throw new SandboxPolicyError('Plugin size is outside the permitted range.');
  inspectGuestMemories(bytes,limits.maxPages);
  let module:WebAssembly.Module;
  try {module=new WebAssembly.Module(bytes as Uint8Array<ArrayBuffer>);}catch{throw new SandboxPolicyError('Invalid WebAssembly module.');}
  const safe=new Set(['input_length','input_load_u8','input_load_u64','alloc','free','store_u8','store_u64','load_u8','load_u64','length','output_set','error_set']);
  if(limits.allowedHosts.length)for(const name of ['http_request','http_status_code'])safe.add(name);
  for(const imported of WebAssembly.Module.imports(module)) {
    if(imported.kind!=='function'||imported.module!=='extism:host/env'||!safe.has(imported.name))throw new SandboxPolicyError('Plugin requests a forbidden host capability.');
  }
  const exports=WebAssembly.Module.exports(module);
  if(!exports.some(item=>item.kind==='function'&&item.name==='transform'))throw new SandboxPolicyError('Plugin must export transform.');
  if(exports.some(item=>item.kind==='memory'||item.kind==='table'))throw new SandboxPolicyError('Exported guest memories and tables are not permitted.');
  return module;
}
