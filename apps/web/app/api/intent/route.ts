import { assertEntitled, parseSanitizedIntent } from '../../../../../packages/contracts/src/index';
import { assertSameOrigin, gatewayFailure, readBoundedJson, readSession, proxyService, GatewayError } from '../../../lib/server';
import { requireModule } from '../../../lib/access';
export async function POST(request:Request) {
  try {
    await assertSameOrigin(request);
    const {principal,token}=await readSession();const intent=parseSanitizedIntent(await readBoundedJson(request));
    requireModule(principal,intent.department);
    if(intent.action==='close_deal')for(const department of ['sales','inventory','billing'] as const)assertEntitled(principal,department,'manager');
    if(intent.text==='find related accounts')for(const department of ['sales','inventory'] as const)assertEntitled(principal,department);
    if(intent.action==='transform')throw new GatewayError(400,'Use an approved plugin reference through the sandbox API. Arbitrary transformation scripts are not accepted here.');
    return proxyService('orchestrator','/intents',token,{method:'POST',body:JSON.stringify(intent)});
  } catch(error){return gatewayFailure(error);}
}
