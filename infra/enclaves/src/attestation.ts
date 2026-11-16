import { createHash,createPublicKey,publicEncrypt,randomBytes,verify,constants,type JsonWebKey } from 'node:crypto';

export interface AttestationPolicy {
  issuer:string;audience:string;launchMeasurements:string[];hostData:string[];
  maxAgeSeconds:number;jwks:{keys:Array<JsonWebKey & {kid?:string;alg?:string;use?:string}>};
}
export class AttestationError extends Error {constructor(){super('Attestation evidence failed verification.');this.name='AttestationError';}}
interface Challenge {expiresAt:number;keyHash:string}
function fail():never {throw new AttestationError();}
export function parseAttestationPolicy(raw:unknown):AttestationPolicy {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
  const p=raw as AttestationPolicy;
  if(Object.keys(p).some(key=>!['issuer','audience','launchMeasurements','hostData','maxAgeSeconds','jwks'].includes(key)))fail();
  const issuer=new URL(p.issuer);if(issuer.protocol!=='https:'||issuer.username||issuer.password||issuer.search||issuer.hash)fail();
  if(typeof p.audience!=='string'||!p.audience||!Number.isInteger(p.maxAgeSeconds)||p.maxAgeSeconds<10||p.maxAgeSeconds>300)fail();
  if(!Array.isArray(p.launchMeasurements)||!p.launchMeasurements.length||p.launchMeasurements.some(m=>!/^[a-f0-9]{96}$/i.test(m)))fail();
  if(!Array.isArray(p.hostData)||!p.hostData.length||p.hostData.some(m=>!/^[a-f0-9]{64}$/i.test(m)))fail();
  if(!p.jwks||!Array.isArray(p.jwks.keys)||!p.jwks.keys.length||p.jwks.keys.length>10)fail();
  for(const key of p.jwks.keys)if(key.kty!=='RSA'||!key.kid||key.alg&&key.alg!=='RS256'||key.use&&key.use!=='sig'||key.d)fail();
  return structuredClone(p);
}
function recipientKey(pem:string) {
  if(typeof pem!=='string'||pem.length>8192)fail();
  try {
    const key=createPublicKey(pem);
    if(key.asymmetricKeyType!=='rsa'||(key.asymmetricKeyDetails?.modulusLength??0)<3072)fail();
    const der=key.export({format:'der',type:'spki'});
    return {key,keyHash:createHash('sha256').update(der).digest('hex')};
  }catch{fail();}
}
/** The reportdata claim must bind both freshness and the guest's ephemeral encryption key. */
export function expectedReportData(nonce:string,keyHash:string):string {
  return createHash('sha512').update(`${nonce}\n${keyHash}`).digest('hex');
}
export class AttestationVerifier {
  private readonly challenges=new Map<string,Challenge>();
  readonly policy:AttestationPolicy;
  constructor(policy:AttestationPolicy,private readonly now:()=>number=()=>Math.floor(Date.now()/1000)) {this.policy=parseAttestationPolicy(policy);}
  challenge(publicKeyPem:string):{nonce:string;expiresAt:number;reportData:string} {
    this.prune();if(this.challenges.size>=1024)fail();
    const {keyHash}=recipientKey(publicKeyPem);const nonce=randomBytes(32).toString('hex');const expiresAt=this.now()+this.policy.maxAgeSeconds;
    this.challenges.set(nonce,{expiresAt,keyHash});
    return {nonce,expiresAt,reportData:expectedReportData(nonce,keyHash)};
  }
  private prune(){for(const [nonce,value] of this.challenges)if(value.expiresAt<=this.now())this.challenges.delete(nonce);}
  verifyEvidence(token:string,publicKeyPem:string):{nonce:string;expiresAt:number;keyHash:string} {
    this.prune();const {keyHash}=recipientKey(publicKeyPem);
    try {
      if(typeof token!=='string'||token.length>32768)fail();
      const parts=token.split('.');if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p)))fail();
      const header=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
      if(header.alg!=='RS256'||header.typ&&header.typ!=='JWT'||typeof header.kid!=='string'||header.crit||header.jwk||header.x5c)fail();
      // jku from untrusted headers is never fetched; only independently pinned issuer keys are used.
      const keys=this.policy.jwks.keys.filter(key=>key.kid===header.kid);if(keys.length!==1)fail();
      const key=createPublicKey({key:keys[0],format:'jwk'});
      if((key.asymmetricKeyDetails?.modulusLength??0)<2048||!verify('RSA-SHA256',Buffer.from(`${parts[0]}.${parts[1]}`),key,Buffer.from(parts[2],'base64url')))fail();
      const c=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')) as Record<string,unknown>;const now=this.now();
      if(c.iss!==this.policy.issuer||!(c.aud===this.policy.audience||Array.isArray(c.aud)&&c.aud.includes(this.policy.audience))||!Number.isInteger(c.exp)||Number(c.exp)<=now||!Number.isInteger(c.iat)||Number(c.iat)>now+5||Number(c.iat)<now-this.policy.maxAgeSeconds||c.nbf!==undefined&&(!Number.isInteger(c.nbf)||Number(c.nbf)>now+5))fail();
      if(c['x-ms-attestation-type']!=='sevsnpvm'||c['x-ms-sevsnpvm-is-debuggable']!==false)fail();
      if(!this.policy.launchMeasurements.includes(String(c['x-ms-sevsnpvm-launchmeasurement']).toLowerCase())||!this.policy.hostData.includes(String(c['x-ms-sevsnpvm-hostdata']).toLowerCase()))fail();
      const runtime=c['x-ms-runtime'] as Record<string,unknown>|undefined;const vm=runtime?.['vm-configuration'] as Record<string,unknown>|undefined;
      if(vm?.['secure-boot']!==true||vm?.['tpm-enabled']!==true)fail();
      const nonce=String(c.nonce);const challenge=this.challenges.get(nonce);
      if(!challenge||challenge.expiresAt<=now||challenge.keyHash!==keyHash||c['x-ms-sevsnpvm-reportdata']!==expectedReportData(nonce,keyHash))fail();
      this.challenges.delete(nonce);
      return {nonce,expiresAt:Math.min(Number(c.exp),challenge.expiresAt),keyHash};
    }catch{fail();}
  }
  /** Release ciphertext only to a nonce-bound, attested guest key. Never return the plaintext key. */
  releaseSecret(token:string,publicKeyPem:string,secret:Uint8Array):{algorithm:'RSA-OAEP-256';ciphertext:string;expiresAt:number} {
    if(secret.byteLength<16||secret.byteLength>128)fail();
    const evidence=this.verifyEvidence(token,publicKeyPem);const {key}=recipientKey(publicKeyPem);
    const ciphertext=publicEncrypt({key,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},secret).toString('base64');
    return {algorithm:'RSA-OAEP-256',ciphertext,expiresAt:evidence.expiresAt};
  }
}
