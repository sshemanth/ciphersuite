import fs from 'node:fs';
import path from 'node:path';
import { parseScannerJson } from './scanner-report.mjs';
const root=path.resolve('.security-evidence');
const argument=process.argv[2];
const dir=argument?path.resolve(argument):path.join(root,fs.readdirSync(root).filter(n=>n.startsWith('verify-')&&fs.existsSync(path.join(root,n,'summary.json'))).sort().at(-1)||'');
const report=JSON.parse(fs.readFileSync(path.join(dir,'summary.json'),'utf8'));
const flagged = report.checks.filter(c=>c.status==='findings'||c.status==='blocked'||c.status==='informational');
if (flagged.length === 0) {
  console.log(`\n=== All Security Audits Passed Cleanly ===`);
  console.log(`✓ Total Checks Passed: ${report.counts?.passed || report.checks.length}`);
  console.log(`✓ Findings: 0`);
  console.log(`✓ Blocked: 0`);
  console.log(`✓ All controls verified.`);
  process.exit(0);
}
for(const check of flagged) {
  console.log(`\n=== ${check.name}: ${check.status} ===`);
  if(!check.log){console.log(check.scope);continue;}
  const stdout=fs.readFileSync(path.join(dir,check.stdoutLog||check.log),'utf8');
  try {
    const parsed=parseScannerJson(stdout);const findings=[];
    for(const result of [parsed].flat()) {
      for(const failed of result.results?.failed_checks||[])findings.push({id:failed.check_id,title:failed.check_name,file:failed.file_path});
      for(const target of result.Results||[]) {
        for(const failed of target.Misconfigurations||[])if(failed.Status==='FAIL')findings.push({id:failed.ID,title:failed.Title,severity:failed.Severity,file:target.Target});
        for(const failed of target.Vulnerabilities||[])findings.push({id:failed.VulnerabilityID,package:failed.PkgName,severity:failed.Severity,installedVersion:failed.InstalledVersion||null,fixedVersion:failed.FixedVersion||null,status:failed.Status||null,dataSource:failed.DataSource?.ID||null,packagePath:failed.PkgPath||null,reference:failed.PrimaryURL||null,target:target.Target});
        for(const secret of target.Secrets||[])findings.push({id:secret.RuleID,severity:secret.Severity,target:target.Target,note:'Secret value deliberately omitted'});
      }
    }
    if(findings.length || check.status==='findings') {
      console.log(JSON.stringify({count:findings.length,findings:findings.slice(0,100)},null,2));continue;
    }
    console.log('No parsed scanner findings; this check remains blocked, not verified.');
  }catch{}
  const stderr=check.stderrLog?fs.readFileSync(path.join(dir,check.stderrLog),'utf8'):'';
  const lines=(stdout+'\n'+stderr).split(/\r?\n/);
  const useful=lines.filter(line=>/^(WARN-NEW|FAIL-NEW|WARN-INPROG|FAIL-INPROG)|permission denied|FATAL|ERROR|ENOSPC|no space|OOM|not a directory|unable|failed|timed? ?out/i.test(line.trim()));
  console.log(useful.length?useful.slice(-45).join('\n'):'No structured findings or recognizable completion/error lines. Inspect the private logs locally.');
}
console.log('\nThis diagnostic omits matched secrets and raw source. Review before sharing.');
