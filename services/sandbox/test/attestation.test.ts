import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,privateDecrypt,constants} from 'node:crypto';
import {AttestationVerifier,type AttestationPolicy} from '../../../infra/enclaves/src/attestation.js';
const signing=generateKeyPairSync('rsa',{modulusLength:2048});const guest=generateKeyPairSync('rsa',{modulusLength:3072});
const publicPem=guest.publicKey.export({format:'pem',type:'spki'}).toString();
const policy:AttestationPolicy={issuer:'https://tenant.attest.azure.net',audience:'ciphersuite-enclave',launchMeasurements:['a'.repeat(96)],hostData:['b'.repeat(64)],maxAgeSeconds:120,jwks:{keys:[{...signing.publicKey.export({format:'jwk'}),kid:'vendor-1',alg:'RS256',use:'sig'}]}};
const token=(claims:Record<string,unknown>,header={alg:'RS256',kid:'vendor-1',typ:'JWT'})=>{
  const data=[header,claims].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');return `${data}.${sign('RSA-SHA256',Buffer.from(data),signing.privateKey).toString('base64url')}`;
};
function claims(nonce:string,reportData:string){return {iss:policy.issuer,aud:policy.audience,iat:1000,nbf:1000,exp:1100,nonce,'x-ms-attestation-type':'sevsnpvm','x-ms-sevsnpvm-is-debuggable':false,'x-ms-sevsnpvm-launchmeasurement':policy.launchMeasurements[0],'x-ms-sevsnpvm-hostdata':policy.hostData[0],'x-ms-sevsnpvm-reportdata':reportData,'x-ms-runtime':{'vm-configuration':{'secure-boot':true,'tpm-enabled':true}}};}
test('attestation validates pinned signature, measurements, nonce and recipient key then releases only encrypted secret',()=>{
  const verifier=new AttestationVerifier(policy,()=>1001);const challenge=verifier.challenge(publicPem);const evidence=token(claims(challenge.nonce,challenge.reportData));
  const secret=Buffer.from('This is a temporary 32-byte secret key.');const result=verifier.releaseSecret(evidence,publicPem,secret);
  assert.equal(result.algorithm,'RSA-OAEP-256');assert.notEqual(result.ciphertext,secret.toString('base64'));
  const decrypted=privateDecrypt({key:guest.privateKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},Buffer.from(result.ciphertext,'base64'));assert.deepEqual(decrypted,secret);
  assert.throws(()=>verifier.releaseSecret(evidence,publicPem,secret),/failed verification/);
});
test('attestation rejects debug, stale evidence, wrong audience, wrong measurement and unrelated recipient reportdata',()=>{
  for(const patch of [{'x-ms-sevsnpvm-is-debuggable':true},{exp:999},{iat:1},{aud:'other'},{'x-ms-sevsnpvm-launchmeasurement':'c'.repeat(96)},{'x-ms-sevsnpvm-reportdata':'0'.repeat(128)},{'x-ms-runtime':{'vm-configuration':{'secure-boot':false,'tpm-enabled':true}}}]) {
    const verifier=new AttestationVerifier(policy,()=>1001);const c=verifier.challenge(publicPem);assert.throws(()=>verifier.verifyEvidence(token({...claims(c.nonce,c.reportData),...patch}),publicPem),/failed verification/);
  }
});
test('untrusted header keys and invalid signature algorithms cannot select attacker-controlled JWKS',()=>{
  const verifier=new AttestationVerifier(policy,()=>1001);const c=verifier.challenge(publicPem);
  const evidence=token(claims(c.nonce,c.reportData),{alg:'HS256',kid:'vendor-1',typ:'JWT'});assert.throws(()=>verifier.verifyEvidence(evidence,publicPem));
  const unknown=token(claims(c.nonce,c.reportData),{alg:'RS256',kid:'attacker',typ:'JWT'});assert.throws(()=>verifier.verifyEvidence(unknown,publicPem));
});
