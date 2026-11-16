import { readFileSync } from 'node:fs';

export interface OrchestratorConfig {
  address:string; namespace:string; taskQueue:string; erpUrl:string; graphUrl:string;
  sandboxUrl:string; key:Buffer; port:number; workerHealthPort:number;
}
function port(value:string|undefined,fallback:number):number {
  const number=Number(value??fallback);
  if(!Number.isInteger(number)||number<1||number>65535) throw new Error('Invalid orchestrator port.');
  return number;
}
function serviceUrl(value:string|undefined,fallback:string):string {
  const url=new URL(value??fallback);
  if(url.username||url.password||url.search||url.hash||!['http:','https:'].includes(url.protocol)) throw new Error('Invalid internal service URL.');
  if(url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]','graph','sandbox','ciphersuite'].includes(url.hostname)) throw new Error('Internal services require HTTPS outside the private service network.');
  return url.toString();
}
export function readConfig(env:NodeJS.ProcessEnv=process.env):OrchestratorConfig {
  const file=env.PLATFORM_SIGNING_KEY_FILE??env.SERVICE_AUTH_SECRET_FILE;
  const key=file?readFileSync(file):Buffer.from(env.NODE_ENV!=='production'?(env.SERVICE_AUTH_SECRET??''):'');
  if(key.byteLength<32) throw new Error('Configure a signing-key file with at least 32 bytes.');
  return {
    key,address:env.TEMPORAL_ADDRESS??'localhost:7233',namespace:env.TEMPORAL_NAMESPACE??'default',
    taskQueue:env.TEMPORAL_TASK_QUEUE??'ciphersuite-deal-close',
    erpUrl:serviceUrl(env.ERP_SERVICE_URL,'http://ciphersuite:3000'),
    graphUrl:serviceUrl(env.GRAPH_SERVICE_URL,'http://graph:4101'),
    sandboxUrl:serviceUrl(env.SANDBOX_SERVICE_URL,'http://sandbox:4102'),
    port:port(env.ORCHESTRATOR_PORT,4100),workerHealthPort:port(env.ORCHESTRATOR_WORKER_HEALTH_PORT,4103),
  };
}
