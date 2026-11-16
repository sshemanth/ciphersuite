import { parseDepartment } from '../../../../../packages/contracts/src/index';
import { assertSameOrigin, gatewayFailure, readBoundedJson, readSession, proxyService, GatewayError } from '../../../lib/server';
export async function GET() {
  try {const {token}=await readSession();return proxyService('erp','/api/platform/config',token);}
  catch(error){return gatewayFailure(error);}
}
export async function PUT(request:Request) {
  try {
    await assertSameOrigin(request);const {principal,token}=await readSession();
    if(principal.role!=='admin')throw new GatewayError(403,'Administrator access is required.');
    const input=await readBoundedJson(request) as Record<string,unknown>;
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!['departments','taxRatePct'].includes(key))||!Array.isArray(input.departments))throw new GatewayError(400,'Provide selected departments and optional tax rate.');
    const departments=input.departments.map(parseDepartment);
    if(new Set(departments).size!==departments.length)throw new GatewayError(400,'Department selections must be unique.');
    const tax=input.taxRatePct;
    if(tax!==undefined&&tax!==null&&(typeof tax!=='number'||!Number.isFinite(tax)||tax<0||tax>100))throw new GatewayError(400,'Tax rate must be between zero and one hundred.');
    return proxyService('erp','/api/platform/config',token,{method:'PUT',body:JSON.stringify({departments,...(tax===undefined?{}:{taxRatePct:tax})})});
  } catch(error){return gatewayFailure(error);}
}
