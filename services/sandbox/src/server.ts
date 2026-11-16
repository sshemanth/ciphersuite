import http from 'node:http';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assertEntitled,parseDepartment,parseJsonRpcRequest,ContractError } from '../../../packages/contracts/src/index.js';
import { verifyPrincipalToken } from '../../../packages/contracts/src/node.js';
import { runPlugin } from './runner.js';
import { MAX_INPUT_BYTES,MAX_PLUGIN_BYTES,DEFAULT_LIMITS,validateLimits,SandboxPolicyError,type SandboxLimits } from './policy.js';

interface ServerConfig {secret:Uint8Array;limits?:SandboxLimits;execute?:typeof runPlugin}
export function createSandboxServer(config:ServerConfig):http.Server {
  if(config.secret.byteLength<32)throw new Error('A signing key of at least 32 bytes is required.');
  const limits=validateLimits(config.limits??DEFAULT_LIMITS);const execute=config.execute??runPlugin;
  const windows=new Map<string,{count:number;until:number}>();let active=0;
  const json=(res:http.ServerResponse,status:number,body:unknown)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));};
  return http.createServer(async(req,res)=>{
    if(req.method==='GET'&&req.url==='/healthz'){json(res,200,{status:'ok',isolation:'wasm-worker',confidentialHardware:'not-asserted'});return;}
    if(req.method!=='POST'||req.url!=='/rpc'){json(res,404,{error:'Not found.'});return;}
    const now=Date.now();for(const [key,value] of windows)if(value.until<=now)windows.delete(key);
    const address=req.socket.remoteAddress??'unknown';const quota=windows.get(address)??{count:0,until:now+60_000};quota.count++;windows.set(address,quota);
    if(quota.count>60||active>=4){json(res,429,{error:'Sandbox capacity exceeded.'});return;}
    if(!req.headers['content-type']?.startsWith('application/json')){json(res,415,{error:'Use application/json.'});return;}
    let id:unknown=null;active++;
    try {
      const authorization=req.headers.authorization;
      if(!authorization?.startsWith('Bearer ')){json(res,401,{error:'Authentication required.'});return;}
      let principal;
      try{principal=verifyPrincipalToken(authorization.slice(7),config.secret);}catch{json(res,401,{error:'Invalid credentials.'});return;}
      assertEntitled(principal,'security','manager');
      const chunks:Buffer[]=[];let size=0;
      for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>MAX_PLUGIN_BYTES*1.5+MAX_INPUT_BYTES+4096)throw new SandboxPolicyError('Request exceeds budget.');chunks.push(Buffer.from(chunk));}
      const rpc=parseJsonRpcRequest(JSON.parse(Buffer.concat(chunks).toString('utf8')));id=rpc.id;
      if(rpc.method!=='sandbox.transform')throw new SandboxPolicyError('Unknown sandbox method.');
      const params=rpc.params as Record<string,unknown>;
      if(!params||typeof params!=='object'||Array.isArray(params)||Object.keys(params).some(key=>!['department','wasmBase64','pluginId','input','entrypoint'].includes(key))||params.entrypoint!=='transform'||typeof params.input!=='string'||(params.pluginId!==undefined ? params.pluginId!=='uppercase-v1'||params.wasmBase64!==undefined : typeof params.wasmBase64!=='string'||params.wasmBase64.length>MAX_PLUGIN_BYTES*1.4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(params.wasmBase64)))throw new SandboxPolicyError('Invalid sandbox parameters.');
      assertEntitled(principal,parseDepartment(params.department));
      const wasm=params.pluginId==='uppercase-v1'?fs.readFileSync(new URL('../plugins/uppercase.wasm',import.meta.url)):Buffer.from(params.wasmBase64 as string,'base64');
      const output=await execute(wasm,params.input,limits);
      json(res,200,{jsonrpc:'2.0',id,result:{output}});
    }catch(error){
      const forbidden=error instanceof ContractError&&/Access denied/.test(error.message);
      json(res,forbidden?403:400,{jsonrpc:'2.0',id,error:{code:forbidden?-32003:-32602,message:forbidden?'Department access denied.':'Sandbox request failed its execution policy.'}});
    }finally{active--;}
  });
}
export function main(){
  const file=process.env.PLATFORM_SIGNING_KEY_FILE??process.env.SERVICE_AUTH_SECRET_FILE;
  if(!file)throw new Error('A mounted platform signing key is required.');
  const port=Number(process.env.SANDBOX_PORT??4102);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid sandbox port.');
  if(process.env.ENCLAVE_REQUIRED==='true')throw new Error('Use the enclave supervisor with an attestation-released signing key; direct sandbox boot cannot establish hardware isolation.');
  const allowedHosts=process.env.SANDBOX_HTTP_ALLOWLIST?process.env.SANDBOX_HTTP_ALLOWLIST.split(','):[];
  const server=createSandboxServer({secret:fs.readFileSync(file),limits:{...DEFAULT_LIMITS,allowedHosts}});
  server.listen(port,process.env.HOST??'0.0.0.0');
  for(const signal of ['SIGTERM','SIGINT'] as const)process.on(signal,()=>server.close(()=>process.exit(0)));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
