// Fast, read-only diagnostic: no scans/downloads/pruning/build/service changes.
import { spawnSync } from 'node:child_process';
import { scanResources } from './scan-resources.mjs';
const report={observedAt:new Date().toISOString(),resources:scanResources()};
const docker=spawnSync('docker',['info','--format','{{.ServerVersion}}'],{encoding:'utf8',timeout:15000});
report.docker={available:docker.status===0,version:docker.status===0?docker.stdout.trim():null};
try {
  const response=await fetch('https://ciphersuite.software/',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(15000)});
  const csp=response.headers.get('content-security-policy');
  report.livePolicy={httpStatus:response.status,enforced:csp,reportOnly:response.headers.get('content-security-policy-report-only'),strictDefaultPresent:Boolean(csp?.includes("default-src 'self'"))};
}catch{report.livePolicy={status:'blocked',reason:'HTTPS observation unavailable'};}
console.log(JSON.stringify(report,null,2));
if(docker.status===0) {
  const usage=spawnSync('docker',['system','df'],{encoding:'utf8',timeout:15000});
  console.log('\nDocker disk inventory (read-only):\n'+(usage.status===0?usage.stdout:'Unavailable'));
}
console.log('No resource was removed. No scanner was run. No verification result is inferred.');
