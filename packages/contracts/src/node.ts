import { createHmac, timingSafeEqual } from 'node:crypto';
import { ContractError, parsePrincipal, type Principal } from './index.js';
export interface TokenOptions { issuer?:string; audience?:string; now?:number }
const defaultIssuer='ciphersuite'; const defaultAudience='agency-platform';
function secretKey(secret:string|Uint8Array):Buffer {
  const key=typeof secret==='string'?Buffer.from(secret,'utf8'):Buffer.from(secret);
  if(key.length<32) throw new ContractError('Signing keys require at least 32 bytes.');
  return key;
}
export function signPrincipalToken(principal:Principal,secret:string|Uint8Array,options:TokenOptions={}):string {
  const parsed=parsePrincipal(principal);const now=options.now??Math.floor(Date.now()/1000);
  if(parsed.expiresAt<=now || parsed.expiresAt>now+3600) throw new ContractError('Session lifetime must be positive and no longer than one hour.');
  const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const payload=Buffer.from(JSON.stringify({iss:options.issuer??defaultIssuer,aud:options.audience??defaultAudience,iat:now,exp:parsed.expiresAt,sub:parsed.subject,principal:parsed})).toString('base64url');
  const signed=`${header}.${payload}`;return `${signed}.${createHmac('sha256',secretKey(secret)).update(signed).digest('base64url')}`;
}
export function verifyPrincipalToken(token:string,secret:string|Uint8Array,options:TokenOptions={}):Principal {
  const key=secretKey(secret);const now=options.now??Math.floor(Date.now()/1000);
  try {
    if(typeof token!=='string'||token.length>8192) throw new Error();
    const parts=token.split('.');if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p))) throw new Error();
    const [head,body,signature]=parts;
    const header=JSON.parse(Buffer.from(head,'base64url').toString('utf8'));
    if(header.alg!=='HS256'||header.typ!=='JWT'||Object.keys(header).some(k=>!['alg','typ'].includes(k))) throw new Error();
    const actual=Buffer.from(signature,'base64url');const expected=createHmac('sha256',key).update(`${head}.${body}`).digest();
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) throw new Error();
    const payload=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
    if(payload.iss!==(options.issuer??defaultIssuer)||payload.aud!==(options.audience??defaultAudience)||!Number.isSafeInteger(payload.iat)||payload.iat>now+30||!Number.isSafeInteger(payload.exp)||payload.exp<=now||payload.exp>payload.iat+3600) throw new Error();
    const principal=parsePrincipal(payload.principal);
    if(payload.sub!==principal.subject||payload.exp!==principal.expiresAt) throw new Error();
    return principal;
  } catch {throw new ContractError('Invalid or expired session token.');}
}
