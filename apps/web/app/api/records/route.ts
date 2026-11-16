import { gatewayFailure, readSession, proxyService } from '../../../lib/server';
import { requireModule } from '../../../lib/access';
export async function GET(request:Request) {
  try {const {principal,token}=await readSession();const department=requireModule(principal,new URL(request.url).searchParams.get('department'));return proxyService('erp',`/api/platform/records?department=${department}`,token);}
  catch(error){return gatewayFailure(error);}
}
