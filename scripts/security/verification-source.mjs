import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// The parent directory must remain private (0700). Only this disposable source tree
// is readable by non-root scanner/container users; never chmod the real checkout.
export function snapshotVerificationSource(root, destination, files) {
  const allowed=/^(src\/|server\/|scripts\/security\/|infra\/|deploy\/|server\.ts$|package(-lock)?\.json$|Dockerfile$|\.dockerignore$|index\.html$|tsconfig\.json$|vite\.config\.|postcss\.config\.|tailwind\.config\.)/;
  fs.mkdirSync(destination,{recursive:true,mode:0o755});fs.chmodSync(destination,0o755);
  const digest=crypto.createHash('sha256');
  const copied=[];
  for(const file of [...new Set(files)].sort()) {
    if(path.isAbsolute(file)||path.posix.normalize(file)!==file||!allowed.test(file))continue;
    if(file.split('/').some(part=>/^\.env(?:\.|$)/.test(part))||/\.(db|sqlite|sqlite3|age|agekey|pem|key)$/i.test(file))continue;
    const original=path.join(root,file);
    if(!fs.existsSync(original))continue;
    const stat=fs.lstatSync(original);if(!stat.isFile())continue;
    const data=fs.readFileSync(original);digest.update(file).update('\0').update(data).update('\0');
    const target=path.join(destination,file);
    let directory=destination;
    for(const part of path.relative(destination,path.dirname(target)).split(path.sep).filter(Boolean)) {
      directory=path.join(directory,part);fs.mkdirSync(directory,{recursive:true,mode:0o755});fs.chmodSync(directory,0o755);
    }
    const mode=stat.mode&0o111?0o755:0o644;
    fs.writeFileSync(target,data,{mode});fs.chmodSync(target,mode);copied.push(file);
  }
  for(const required of ['server.ts','Dockerfile','package.json','package-lock.json','index.html','tsconfig.json']) {
    if(!copied.includes(required))throw new Error(`Verification build context missing ${required}`);
  }
  return {sourceDigestSha256:digest.digest('hex'),copiedFiles:copied.length};
}

// Only call for an archive in the private disposable verification directory.
export function prepareScannerArchive(archive) {
  const stat=fs.lstatSync(archive);
  if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Scanner archive must be a regular disposable file');
  fs.chmodSync(archive,0o644);
}
