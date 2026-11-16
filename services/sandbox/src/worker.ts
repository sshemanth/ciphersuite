import { parentPort,workerData } from 'node:worker_threads';
import createPlugin from '@extism/extism';
import { validatePlugin, type SandboxLimits } from './policy.js';
interface Work {wasm:Uint8Array;input:string;limits:SandboxLimits}
const work=workerData as Work;
try {
  validatePlugin(work.wasm,work.limits);
  const plugin=await createPlugin(work.wasm.buffer as ArrayBuffer,{
    useWasi:false,enableWasiOutput:false,runInWorker:true,
    allowedPaths:{},allowedHosts:work.limits.allowedHosts,config:{},
    memory:{maxPages:work.limits.maxPages,maxHttpResponseBytes:65536},timeoutMs:work.limits.timeoutMs,
  });
  try {
    const output=await plugin.call('transform',work.input);
    const result=output?.string()??'';
    if(Buffer.byteLength(result,'utf8')>65536)throw new Error('Output exceeds budget');
    parentPort!.postMessage({ok:true,output:result});
  } finally {await plugin.close();}
} catch {parentPort!.postMessage({ok:false,error:'Plugin failed or exceeded its execution budget.'});}
