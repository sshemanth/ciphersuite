import 'server-only';
import { cookies, headers } from 'next/headers';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parsePrincipal, type Principal } from '../../../packages/contracts/src/index';
import { verifyPrincipalToken } from '../../../packages/contracts/src/node';

export class GatewayError extends Error {
  constructor(readonly status:number,message:string) {super(message);}
}
function serviceUrl(name:'ERP_SERVICE_URL'|'ORCHESTRATOR_SERVICE_URL'):string {
  const fallback=name==='ERP_SERVICE_URL'?'http://ciphersuite:3000':'http://orchestrator:4102';
  const url=new URL(process.env[name]??fallback);
  if(url.username||url.password||!['http:','https:'].includes(url.protocol)) throw new GatewayError(503,'Service configuration is invalid.');
  return url.origin;
}
async function tokenKey():Promise<Buffer> {
  const file=process.env.PLATFORM_SIGNING_KEY_FILE;
  if(!file) throw new GatewayError(503,'Session verification is not configured.');
  const key=await readFile(file);
  if(key.length<32) throw new GatewayError(503,'Session verification is not configured.');
  return key;
}
/** Every request re-resolves ERP permissions. The short-lived service bearer never enters client props. */
export async function readSession():Promise<{principal:Principal;token:string}> {
  const jar=await cookies();const sid=jar.get('bizsuite_sid');
  if(!sid) throw new GatewayError(401,'Sign in to your CipherSuite workspace first.');
  const key=await tokenKey();
  const cookieHeader=`bizsuite_sid=${encodeURIComponent(sid.value)}`;
  const time=String(Math.floor(Date.now()/1000));
  const proof=createHmac('sha256',key).update(`${time}\n${cookieHeader}`).digest('hex');
  const response=await fetch(serviceUrl('ERP_SERVICE_URL')+'/api/platform/session',{
    headers:{Cookie:cookieHeader,'X-Platform-Gateway-Time':time,'X-Platform-Gateway-Proof':proof},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000),
  });
  if(!response.ok) throw new GatewayError(response.status===401?401:403,'Your workspace session is not available.');
  const result=await response.json() as {principal:unknown;token:unknown};
  if(typeof result.token!=='string') throw new GatewayError(503,'Session service returned an invalid result.');
  const principal=verifyPrincipalToken(result.token,key);
  const claimed=parsePrincipal(result.principal);
  if(JSON.stringify(principal)!==JSON.stringify(claimed)) throw new GatewayError(503,'Session verification failed.');
  return {principal,token:result.token};
}
export async function assertSameOrigin(request:Request):Promise<void> {
  const incoming=await headers();const origin=request.headers.get('origin');
  const host=incoming.get('host');
  if(!origin || !host || new URL(origin).host!==host) throw new GatewayError(403,'A same-origin request is required.');
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json') throw new GatewayError(415,'Use JSON request content.');
  if(Number(request.headers.get('content-length')??0)>16_384) throw new GatewayError(413,'The request is too large.');
}
export async function readBoundedJson(request:Request):Promise<unknown> {
  const text=await request.text();if(text.length>16_384) throw new GatewayError(413,'The request is too large.');
  try {return JSON.parse(text);}catch {throw new GatewayError(400,'Provide valid JSON.');}
}
export async function proxyService(service:'erp'|'orchestrator',path:string,token:string,options:RequestInit={}):Promise<Response> {
  const url=serviceUrl(service==='erp'?'ERP_SERVICE_URL':'ORCHESTRATOR_SERVICE_URL')+path;
  const sid=(await cookies()).get('bizsuite_sid');
  const response=await fetch(url,{...options,headers:{...options.headers,...(service==='erp'&&sid?{Cookie:`bizsuite_sid=${encodeURIComponent(sid.value)}`} : {}),Authorization:`Bearer ${token}`,'Content-Type':'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const raw=await response.text();
  if(raw.length>1_000_000) throw new GatewayError(502,'Service response exceeds the permitted size.');
  let body:unknown;try {body=JSON.parse(raw);}catch {throw new GatewayError(502,'Service returned an invalid response.');}
  return Response.json(body,{status:response.status,headers:{'Cache-Control':'no-store'}});
}
export function gatewayFailure(error:unknown):Response {
  return Response.json({error:error instanceof GatewayError?error.message:'The request could not be completed.'},{status:error instanceof GatewayError?error.status:400,headers:{'Cache-Control':'no-store'}});
}
