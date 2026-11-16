import { notFound, redirect } from 'next/navigation';
import { readSession, GatewayError } from '../../lib/server';
import { requireModule } from '../../lib/access';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import type { Department } from '../../../../packages/contracts/src/index';
const modules:Record<Department,()=>Promise<{default:React.ComponentType<{role:string}>}>>={
  sales:()=>import('../../features/sales'),support:()=>import('../../features/support'),inventory:()=>import('../../features/inventory'),
  billing:()=>import('../../features/billing'),hr:()=>import('../../features/hr'),analytics:()=>import('../../features/analytics'),security:()=>import('../../features/security'),
};
export default async function DepartmentPage({params}:{params:Promise<{department:string}>}) {
  let session:Awaited<ReturnType<typeof readSession>>;
  try {session=await readSession();}catch(error){if(error instanceof GatewayError && error.status===401)redirect('/');notFound();}
  let department:Department;try {department=requireModule(session.principal,(await params).department);}catch {notFound();}
  const Component=(await modules[department]()).default;
  return <WorkspaceShell principal={session.principal} active={department}><Component role={session.principal.role}/></WorkspaceShell>;
}
