import { Worker } from 'node:worker_threads';
import { DEFAULT_LIMITS,MAX_INPUT_BYTES,validateLimits,validatePlugin,SandboxPolicyError,type SandboxLimits } from './policy.js';
export async function runPlugin(wasm:Uint8Array,input:string,limits:SandboxLimits=DEFAULT_LIMITS):Promise<string> {
  const policy=validateLimits(limits);validatePlugin(wasm,policy);
  if(typeof input!=='string'||Buffer.byteLength(input,'utf8')>MAX_INPUT_BYTES)throw new SandboxPolicyError('Input exceeds execution budget.');
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js',import.meta.url),{
      workerData:{wasm,input,limits:policy},env:{},
      resourceLimits:{maxOldGenerationSizeMb:64,maxYoungGenerationSizeMb:16,stackSizeMb:4},
    });
    let done=false;
    const finish=(error?:Error,output?:string)=>{
      if(done)return;done=true;clearTimeout(timer);void worker.terminate();
      if(error)reject(error);else resolve(output!);
    };
    // Includes module compilation and SDK setup, not just guest CPU time.
    const timer=setTimeout(()=>finish(new SandboxPolicyError('Plugin exceeded its execution deadline.')),policy.timeoutMs+500);
    worker.once('error',()=>finish(new SandboxPolicyError('Plugin worker failed.')));
    worker.once('exit',code=>{if(!done)finish(new SandboxPolicyError(`Plugin worker exited without a result (${code}).`));});
    worker.on('message',(result:unknown)=>{
      const response=result as {ok?:boolean;output?:string};
      if(response?.ok===true&&typeof response.output==='string'&&Buffer.byteLength(response.output,'utf8')<=MAX_INPUT_BYTES)finish(undefined,response.output);
      else finish(new SandboxPolicyError('Plugin failed or exceeded its execution budget.'));
    });
  });
}
