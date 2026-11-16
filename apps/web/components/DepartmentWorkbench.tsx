'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DEPARTMENT_LABELS, type Department } from '../../../packages/contracts/src/index';
import type { EdgeInput, EdgeResult } from '../lib/edge/privacy';
import { MODULES } from '../lib/access';

interface RecordReference {id:string;kind:string;status?:string}
interface WorkflowState {workflowId:string;status:string;result?:unknown;error?:string}
interface WorkerReply {id:string;result?:EdgeResult|{runtime:'wasm'|'webgpu'};error?:string;progress?:number}
export function DepartmentWorkbench({department,role}:{department:Department;role:string}) {
  const [records,setRecords]=useState<RecordReference[]>([]);const [recordError,setRecordError]=useState('');
  const [raw,setRaw]=useState('Show records');const [names,setNames]=useState('');
  const [dealId,setDealId]=useState('');const [productId,setProductId]=useState('');const [quantity,setQuantity]=useState('1');const [contactId,setContactId]=useState('');
  const [preview,setPreview]=useState<EdgeResult|null>(null);const [result,setResult]=useState<unknown>(null);const [workflow,setWorkflow]=useState<WorkflowState|null>(null);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [runtime,setRuntime]=useState('Local Wasm parser');const [modelLoading,setModelLoading]=useState(false);
  const worker=useRef<Worker|null>(null);const pending=useRef(new Map<string,{resolve:(result:WorkerReply['result'])=>void;reject:(error:Error)=>void}>());
  useEffect(()=>{
    const instance=new Worker(new URL('../workers/local-ai.worker.ts',import.meta.url),{type:'module'});worker.current=instance;
    instance.onmessage=(event:MessageEvent<WorkerReply>)=>{
      const message=event.data;
      if(message.progress!==undefined){setRuntime(`Loading local WebGPU model · ${message.progress}%`);return;}
      const request=pending.current.get(message.id);if(!request)return;pending.current.delete(message.id);
      if(message.error)request.reject(new Error(message.error));else request.resolve(message.result);
    };
    instance.onerror=()=>{for(const item of pending.current.values())item.reject(new Error('The local worker stopped. Refresh before sending another request.'));pending.current.clear();};
    return ()=>{instance.terminate();worker.current=null;for(const item of pending.current.values())item.reject(new Error('Local processing ended.'));pending.current.clear();};
  },[]);
  const callWorker=(type:'parse'|'load-model',input?:EdgeInput)=>new Promise<WorkerReply['result']>((resolve,reject)=>{
    if(!worker.current){reject(new Error('The local processor is not ready.'));return;}
    const id=crypto.randomUUID();pending.current.set(id,{resolve,reject});worker.current.postMessage({id,type,input});
  });
  const refresh=async()=>{
    setRecordError('');
    try {const response=await fetch(`/api/records?department=${department}`,{cache:'no-store'});const body=await response.json();if(!response.ok)throw new Error(body.error??'Could not load records.');setRecords(Array.isArray(body.records)?body.records:[]);}
    catch(issue){setRecordError(issue instanceof Error?issue.message:'Could not load records.');}
  };
  useEffect(()=>{void refresh();},[department]);
  useEffect(()=>{
    if(!workflow?.workflowId||!['RUNNING','CONTINUED_AS_NEW'].includes(workflow.status))return;
    let live=true;
    const timer=setInterval(()=>void(async()=>{
      try {const response=await fetch(`/api/workflows/${encodeURIComponent(workflow.workflowId)}`,{cache:'no-store'});const next=await response.json();if(!response.ok)throw new Error(next.error??'Could not read workflow status.');if(live){setWorkflow(next);if(next.status!=='RUNNING')void refresh();}}
      catch(issue){if(live)setError(issue instanceof Error?issue.message:'Workflow status is unavailable.');}
    })(),2000);
    return ()=>{live=false;clearInterval(timer);};
  },[workflow?.workflowId,workflow?.status]);
  const inspect=async(event:FormEvent)=>{
    event.preventDefault();setError('');setBusy(true);setPreview(null);setResult(null);
    try {const parsed=await callWorker('parse',{raw,department,requestId:crypto.randomUUID(),entityNames:names.split(',').map(s=>s.trim()).filter(Boolean),
      ...(dealId?{dealId}:{}),...(productId?{productId}:{}),quantity:Number(quantity),...(contactId?{contactId}:{})});
      setPreview(parsed as EdgeResult);
    }catch(issue){setError(issue instanceof Error?issue.message:'Local parsing failed.');}finally{setBusy(false);}
  };
  const execute=async()=>{
    if(!preview)return;setBusy(true);setError('');
    try {const response=await fetch('/api/intent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(preview.intent)});const body=await response.json();if(!response.ok)throw new Error(body.error??'The request was rejected.');setResult(body);if(body.workflowId)setWorkflow(body);else void refresh();}
    catch(issue){setError(issue instanceof Error?issue.message:'The request could not be confirmed. Retry the same approved request to avoid duplicates.');}finally{setBusy(false);}
  };
  const enableModel=async()=>{
    setError('');setModelLoading(true);
    try {await callWorker('load-model');setRuntime('Local WebGPU model + deterministic Wasm guard');}
    catch(issue){setRuntime('Local Wasm parser');setError(issue instanceof Error?issue.message:'The local model is unavailable.');}finally{setModelLoading(false);}
  };
  return <div className="stack"><header><span className="eyebrow">Selected department</span><h1>{DEPARTMENT_LABELS[department]}</h1><p className="lead">{MODULES[department].description}</p><span className="pill">{runtime}</span></header>
    <section className="card"><div className="row" style={{justifyContent:'space-between'}}><h2>Live record references</h2><button className="button secondary" onClick={()=>void refresh()}>Refresh</button></div><p>Only opaque IDs, kinds, and states appear here. Open the existing workspace to inspect full business records.</p>
      {recordError&&<p role="alert" className="error">{recordError}</p>}
      {!!records.length?<div className="scroll"><table><thead><tr><th>Record ID</th><th>Kind</th><th>State</th></tr></thead><tbody>{records.map(record=><tr key={`${record.kind}:${record.id}`}><td>{record.id}</td><td>{record.kind}</td><td>{record.status??'Available'}</td></tr>)}</tbody></table></div>:<p className="empty">No visible references were returned.</p>}
    </section>
    <section className="card"><h2>Process a request locally</h2><p>The worker masks known names, emails, phone numbers, and monetary figures. All remaining prose is discarded before network egress; only the approved structured command below can leave this browser.</p>
      <form onSubmit={inspect} className="stack"><label>Business request<textarea value={raw} maxLength={4000} onChange={event=>{setRaw(event.target.value);setPreview(null);}}/></label>
        <label>Known customer names · local only<input value={names} maxLength={2000} onChange={event=>{setNames(event.target.value);setPreview(null);}} placeholder="Names separated by commas"/></label>
        {department==='sales'&&<fieldset className="fields"><legend>Optional workflow and graph references</legend><label>Deal ID<input value={dealId} maxLength={128} onChange={event=>{setDealId(event.target.value);setPreview(null);}}/></label><label>Product ID<input value={productId} maxLength={128} onChange={event=>{setProductId(event.target.value);setPreview(null);}}/></label><label>Units to reserve<input type="number" min={1} max={1000000} step={1} value={quantity} onChange={event=>{setQuantity(event.target.value);setPreview(null);}}/></label><label>Contact ID for related-account traversal<input value={contactId} maxLength={128} onChange={event=>{setContactId(event.target.value);setPreview(null);}}/></label></fieldset>}
        <div className="row"><button className="button" type="submit" disabled={busy||modelLoading}>Inspect locally</button><button className="button secondary" type="button" disabled={busy||modelLoading} onClick={()=>void enableModel()}>Enable browser model</button></div>
      </form><p className="muted">The optional model downloads weights for WebGPU. When unsupported, the compiled Wasm classifier remains available. No cloud inference fallback runs.</p>
      {department==='sales'&&<p className="notice">To close a deal, enter “Close deal” with a deal ID, product ID and quantity. A manager needs Sales, Inventory and Billing access. The server derives invoice values from existing records. For relationship intelligence, enter “Find related accounts” and a Contact ID.</p>}
      {preview&&<div className="stack" style={{marginTop:20}}><div className="notice">Local parser: {preview.parserMs.toFixed(2)} ms · Redacted tokens: {Object.values(preview.redactionCounts).reduce((a,b)=>a+b,0)}. This timing excludes model loading and LLM inference.</div><label>Approved network payload<pre>{JSON.stringify(preview.intent,null,2)}</pre></label><button className="button" disabled={busy||(preview.intent.action==='close_deal'&&role==='staff')} onClick={()=>void execute()}>Run approved request</button></div>}
      {error&&<p role="alert" className="error">{error}</p>}
    </section>
    {result!==null&&<section className="card" aria-live="polite"><h2>{workflow?'Durable workflow':'Authorized result'}</h2>{workflow&&<p className="pill">{workflow.status}</p>}<pre>{JSON.stringify(workflow??result,null,2)}</pre><p className="muted">Retries reuse the approved request ID. A failure is reported instead of being labelled successful.</p></section>}
  </div>;
}
