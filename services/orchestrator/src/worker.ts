import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { NativeConnection, Worker } from '@temporalio/worker';
import { createActivities } from './activities.js';
import { readConfig } from './config.js';

const config=readConfig();const connection=await NativeConnection.connect({address:config.address});
const worker=await Worker.create({connection,namespace:config.namespace,taskQueue:config.taskQueue,
  workflowsPath:fileURLToPath(new URL('./workflows.ts',import.meta.url)),
  activities:createActivities({erpUrl:config.erpUrl,graphUrl:config.graphUrl,serviceAuthSecret:config.key}),
  maxConcurrentActivityTaskExecutions:20,maxConcurrentWorkflowTaskExecutions:10,
});
let ready=true;
const health=createServer((req,res)=>{
  if(req.url!=='/healthz') {res.writeHead(404);res.end();return;}
  res.writeHead(ready?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify({status:ready?'ready':'stopping',service:'temporal-worker'}));
}).listen(config.workerHealthPort,'0.0.0.0');
const shutdown=()=>{ready=false;worker.shutdown();};
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
try {await worker.run();}
finally {ready=false;health.close();await connection.close();}
