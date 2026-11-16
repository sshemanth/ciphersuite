import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

// Code-only Graphify extraction never invokes its semantic/model pass.
const root=process.cwd();
const output=path.join(root,'build','context-index');
mkdirSync(output,{recursive:true});
execFileSync(process.env.GRAPHIFY_BIN || 'graphify',['extract',root,'--code-only','--no-cluster','--out',output],{stdio:'inherit',timeout:60_000});
const graphPath=path.join(output,'graphify-out','graph.json');
const raw=readFileSync(graphPath);
const graph=JSON.parse(raw);
const evidence={format:1,mode:'code-only-local-ast',graphSha256:createHash('sha256').update(raw).digest('hex'),
  nodes:graph.nodes?.length ?? 0,edges:(graph.edges ?? graph.links)?.length ?? 0,
  sources:['server/db.ts','server/entityTableMap.ts','src/config/moduleRegistry.ts'].map(file=>({file,sha256:createHash('sha256').update(readFileSync(path.join(root,file))).digest('hex')}))};
writeFileSync(path.join(output,'manifest.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence,null,2));
