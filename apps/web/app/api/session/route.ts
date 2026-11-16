import { readSession, gatewayFailure } from '../../../lib/server';
export const dynamic='force-dynamic';
export async function GET() {
  try {const {principal}=await readSession();return Response.json({principal},{headers:{'Cache-Control':'no-store'}});}
  catch(error){return gatewayFailure(error);}
}
