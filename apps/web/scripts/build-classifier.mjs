import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
// Compile the small audited WAT classifier into its corresponding WebAssembly binary.
const hash=word=>{let n=0x811c9dc5;for(const c of word)n=Math.imul(n^c.charCodeAt(0),0x01000193);return n|0;};
const uleb=n=>{const bytes=[];do{let b=n&127;n>>>=7;if(n)b|=128;bytes.push(b);}while(n);return bytes;};
const sleb=n=>{const bytes=[];let more=true;while(more){let b=n&127;n>>=7;more=!((n===0&&(b&64)===0)||(n===-1&&(b&64)!==0));if(more)b|=128;bytes.push(b);}return bytes;};
const section=(id,data)=>[id,...uleb(data.length),...data];
const close=hash('close'),transform=hash('transform');
const instructions=[0,0x20,0,0x41,...sleb(close),0x46,0x04,0x7f,0x41,1,0x05,0x20,0,0x41,...sleb(transform),0x46,0x04,0x7f,0x41,2,0x05,0x41,0,0x0b,0x0b,0x0b];
const name=[...new TextEncoder().encode('classify')];
const binary=new Uint8Array([0,97,115,109,1,0,0,0,...section(1,[1,0x60,1,0x7f,1,0x7f]),...section(3,[1,0]),...section(7,[1,...uleb(name.length),...name,0,0]),...section(10,[1,...uleb(instructions.length),...instructions])]);
if(!WebAssembly.validate(binary))throw new Error('Classifier compilation failed validation.');
const directory=fileURLToPath(new URL('../public/wasm/',import.meta.url));await mkdir(directory,{recursive:true});
await writeFile(directory+'intent-classifier.wasm',binary);
await writeFile(directory+'intent-classifier.wat',`(module\n  (func (export "classify") (param $wordHash i32) (result i32)\n    local.get $wordHash i32.const ${close} i32.eq\n    if (result i32) i32.const 1\n    else local.get $wordHash i32.const ${transform} i32.eq\n      if (result i32) i32.const 2 else i32.const 0 end\n    end))\n`);
console.log(`Compiled audited local classifier (${binary.length} bytes).`);
