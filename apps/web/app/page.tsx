import Link from 'next/link';
import { readSession } from '../lib/server';
import { MODULES, availableModules } from '../lib/access';
import { WorkspaceShell } from '../components/WorkspaceShell';
export default async function Home() {
  let session:Awaited<ReturnType<typeof readSession>>;
  try {session=await readSession();}
  catch {return <main className="main"><div className="card" style={{maxWidth:640,margin:'10vh auto'}}><span className="eyebrow">CipherSuite</span><h1>Your business, connected.</h1><p className="lead">Sign in through your existing CipherSuite workspace, then return here to use selected departments, local AI parsing, and durable business workflows.</p><a className="button" href="/legacy">Sign in to CipherSuite</a><p className="muted">A verified workspace session is required. This page never asks you to paste access tokens.</p></div></main>;}
  const {principal}=session;const modules=availableModules(principal);
  return <WorkspaceShell principal={principal}><span className="eyebrow">One workspace · Seven departments</span><h1>Make business flow.</h1><p className="lead">Move from a local request to an authorized workflow. Customer prose stays in your browser; the backend receives only canonical commands and bounded record references.</p><div className="row"><span className="pill">Light workspace</span><span className="pill">Local privacy boundary</span><span className="pill">Durable execution</span></div>
    <div className="grid">{modules.map(department=><Link className="card card-link" key={department} href={`/${department}`}><span className="eyebrow">Department</span><h2 style={{marginTop:10}}>{MODULES[department].title}</h2><p>{MODULES[department].description}</p><span className="muted">Open department →</span></Link>)}</div>
    {!modules.length&&<div className="notice">No departments are enabled for this account. Ask an administrator to select your company’s departments and grant your role access.</div>}
    <section className="card"><h2>Keep authority separate from AI</h2><p>The browser model can help classify a request. Server permissions, typed contracts, idempotency, and activity compensation control what can actually run.</p><p className="muted">Confidential execution requires an attested production deployment. A local Docker run does not establish hardware enclave protection.</p></section>
  </WorkspaceShell>;
}
