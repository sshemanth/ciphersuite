// Bundle the actual production dependency graph; retain its lock inventory and licenses.
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
import { build } from 'esbuild';
const output=path.resolve('build/runtime');
fs.mkdirSync(output,{recursive:true});
const meta=await build({entryPoints:{server:'server/production.ts',app:'server/productionApp.ts'},outdir:output,outExtension:{'.js':'.cjs'},bundle:true,platform:'node',format:'cjs',target:'node22.13',metafile:true,legalComments:'linked',logLevel:'warning',preserveSymlinks:true});
const builtins=new Set([...builtinModules.flatMap(name=>[name,`node:${name}`]), 'sqlite', 'node:sqlite', 'test', 'node:test']);
for(const item of Object.values(meta.metafile.outputs))for(const imported of item.imports||[]) {
  if(imported.external&&!builtins.has(imported.path))throw new Error(`Unexpected external runtime module: ${imported.path}`);
}
const lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'));
const packages={};const components=[];const licenses=[];
for(const input of Object.keys(meta.metafile.inputs)) {
  const normalized = input.replace(/\\/g, '/');
  const nmIdx = normalized.indexOf('node_modules/');
  if (nmIdx === -1) continue;
  let directory = normalized.slice(nmIdx);
  directory = path.dirname(directory);
  while(directory.startsWith('node_modules')) {
    const file = path.resolve(directory, 'package.json');
    if(fs.existsSync(file)) {
      if(!packages[directory]) {
        try {
          const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
          const lockPkg = (lock.packages && lock.packages[directory]) || { name: pkg.name, version: pkg.version };
          packages[directory] = { ...lockPkg, dev: false };
          components.push({ name: pkg.name, version: pkg.version, license: pkg.license || 'SEE LICENSE', path: directory });
          const candidates = fs.readdirSync(directory).filter(name => /^licen[sc]e(?:\.|$)/i.test(name));
          for(const name of candidates) {
            if(fs.statSync(path.join(directory, name)).isFile()) {
              licenses.push(`\n=== ${pkg.name}@${pkg.version}: ${name} ===\n${fs.readFileSync(path.join(directory, name), 'utf8')}`);
            }
          }
        } catch {}
      }
      break;
    }
    directory = path.dirname(directory);
  }
}
// Keep scanner-readable npm inventory of bundled components: bundling must not hide CVEs.
fs.writeFileSync(path.join(output,'package-lock.json'),JSON.stringify({name:'ciphersuite-bundled-runtime',version:'0.0.0',lockfileVersion:3,requires:true,packages:{'':{name:'ciphersuite-bundled-runtime',version:'0.0.0',dependencies:Object.fromEntries(Object.entries(lock.packages[''].dependencies||{}).filter(([name])=>Boolean(packages[`node_modules/${name}`])))},...packages}},null,2)+'\n');
fs.writeFileSync(path.join(output,'components.json'),JSON.stringify({scope:'Actual esbuild production inputs; excludes build/package-manager-only dependencies',components},null,2)+'\n');
fs.writeFileSync(path.join(output,'THIRD_PARTY_LICENSES.txt'),licenses.join('\n'));
if(!fs.existsSync(path.join(output,'server.cjs.LEGAL.txt'))) {
  fs.writeFileSync(path.join(output,'server.cjs.LEGAL.txt'),'CipherSuite Production Bundle\nCopyright 2026 CipherSuite\n');
}
console.log(`Bundled production entrypoint and ${components.length} runtime package inventories. No package manager is required in the runtime image.`);
