import Link from 'next/link';
import { DEPARTMENT_LABELS, type Department, type Principal } from '../../../packages/contracts/src/index';
import { availableModules } from '../lib/access';
export function WorkspaceShell({principal,active,children}:{principal:Principal;active?:Department;children:React.ReactNode}) {
  const departments=availableModules(principal);
  return <div className="shell"><aside className="rail"><Link href="/" className="brand">CipherSuite<small>Autonomous workspace</small></Link>
    <nav className="nav" aria-label="Selected departments">{departments.map(department=><Link key={department} href={`/${department}`} aria-current={active===department?'page':undefined}>{DEPARTMENT_LABELS[department]}</Link>)}</nav>
    <div className="rail-note">Only selected, permitted departments appear here. Permissions are checked again for every request.<br/><br/><a href="/legacy">Open existing workspace</a></div>
  </aside><main className="main">{children}<footer>Local PII redaction applies to this autonomous workspace. Existing business forms retain their established data handling.</footer></main></div>;
}
