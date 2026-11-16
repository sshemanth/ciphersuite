import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const files=[];async function walk(directory){for(const entry of await readdir(directory,{withFileTypes:true})){if(['node_modules','.next'].includes(entry.name))continue;const file=path.join(directory,entry.name);if(entry.isDirectory())await walk(file);else if(/\.(?:tsx?|css)$/.test(file))files.push(file);}}await walk(root);
const forbidden=[/\bdark:/,/prefers-color-scheme\s*:\s*dark/,/color-scheme\s*:\s*dark/,/bg-(?:black|(?:slate|gray|neutral|zinc|stone)-(?:[6-9]00|950))\b/,/(?:background(?:-color)?\s*:\s*|backgroundColor\s*:\s*['"])(?:#(?:000(?:000)?|0[fF]172[aA]|111827|1[eE]293[bB])\b|black)/];
const violations=[];for(const file of files){const body=await readFile(file,'utf8');for(const regex of forbidden)if(regex.test(body))violations.push(path.relative(root,file));}if(violations.length)throw new Error(`Light-palette violations: ${violations.join(', ')}`);console.log(`Verified ${files.length} UI/source files: light surfaces only.`);
