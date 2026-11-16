import { parseOpaqueId } from '../../../../../../packages/contracts/src/index';
import { gatewayFailure, readSession, proxyService } from '../../../../lib/server';
export async function GET(_request:Request,context:{params:Promise<{id:string}>}) {
  try {const {token}=await readSession();const id=parseOpaqueId((await context.params).id);return proxyService('orchestrator',`/workflows/${encodeURIComponent(id)}`,token);}
  catch(error){return gatewayFailure(error);}
}
