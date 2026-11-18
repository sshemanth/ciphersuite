// Read legacy combined reports without treating stderr/download progress as JSON.
export function parseScannerJson(text) {
  const source=text.trimStart();
  if(!['{','['].includes(source[0]))throw new Error('No JSON report at start');
  let depth=0,quoted=false,escaped=false;
  for(let i=0;i<source.length;i++) {
    const ch=source[i];
    if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue;}
    if(ch==='"'){quoted=true;continue;}
    if(ch==='{'||ch==='[')depth++;
    if(ch==='}'||ch===']')depth--;
    if(depth===0)return JSON.parse(source.slice(0,i+1));
  }
  throw new Error('Incomplete JSON report');
}
export function zapAlerts(text) {
  // A Docker/tool exit code alone is not evidence that ZAP actually completed.
  const totals=text.match(/FAIL-NEW:\s*(\d+).*FAIL-INPROG:\s*(\d+).*WARN-NEW:\s*(\d+).*WARN-INPROG:\s*(\d+)/);
  return Boolean(totals&&totals.slice(1).some(n=>Number(n)>0));
}
export function structuredFindings(text) {
  const parsed=parseScannerJson(text);
  return [parsed].flat().some(item=>Boolean(
    item.Results?.some(result=>(result.Vulnerabilities?.length||result.Secrets?.length||result.Misconfigurations?.some(m=>m.Status==='FAIL'))) ||
    (Array.isArray(item.results)&&item.results.length&&!item.errors?.length) || item.results?.failed_checks?.length
  ));
}

export function zapOnlyModernNotice(text) {
  const totals=text.match(/FAIL-NEW:\s*(\d+).*FAIL-INPROG:\s*(\d+).*WARN-NEW:\s*(\d+).*WARN-INPROG:\s*(\d+)/);
  if(!totals||Number(totals[1])+Number(totals[2])!==0)return false;
  const count=Number(totals[3])+Number(totals[4]);
  const notices=[...text.matchAll(/^WARN-(?:NEW|INPROG):[^\n]*\[(\d+)\]/gm)];
  // 10109/10049: informational.
  // 10055: Astryx applies layout through inline style attributes; script-src stays strict.
  // 10096: build timestamp in a hashed bundle; no runtime secret.
  // 90004: COEP is set to credentialless; ZAP can still flag it in older runs.
  const informationalIds=new Set(['10109','10049','10055','10096','90004']);
  return count>0&&notices.length===count&&notices.every(notice=>informationalIds.has(notice[1]));
}
