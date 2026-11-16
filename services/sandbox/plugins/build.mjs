import { writeFile } from 'node:fs/promises';
// Minimal deterministic encoder for the checked-in uppercase.wat module. No network compiler needed.
const u=n=>{const out=[];do{let byte=n&127;n>>>=7;if(n)byte|=128;out.push(byte);}while(n);return out;};
const str=s=>{const bytes=[...new TextEncoder().encode(s)];return [...u(bytes.length),...bytes];};
const vector=items=>[...u(items.length),...items.flat()];
const section=(id,data)=>[id,...u(data.length),...data];
const func=(parameters,results)=>[0x60,...vector(parameters.map(x=>[x])),...vector(results.map(x=>[x]))];
const types=[func([],[0x7e]),func([0x7e],[0x7f]),func([0x7e],[0x7e]),func([0x7e,0x7f],[]),func([0x7e,0x7e],[]),func([],[0x7f])];
const names=['input_length','input_load_u8','alloc','store_u8','output_set'];
const imports=names.map((name,index)=>[...str('extism:host/env'),...str(name),0,...u(index)]);
const body=[2,3,0x7e,1,0x7f,
  0x10,0,0x21,0, 0x20,0,0x10,2,0x21,2,
  0x02,0x40,0x03,0x40,
  0x20,1,0x20,0,0x5a,0x0d,1,
  0x20,1,0x10,1,0x21,3,
  0x20,3,0x41,0xe1,0,0x4f,0x20,3,0x41,0xfa,0,0x4d,0x71,
  0x04,0x40,0x20,3,0x41,32,0x6b,0x21,3,0x0b,
  0x20,2,0x20,1,0x7c,0x20,3,0x10,3,
  0x20,1,0x42,1,0x7c,0x21,1,0x0c,0,0x0b,0x0b,
  0x20,2,0x20,0,0x10,4,0x41,0,0x0b];
const binary=new Uint8Array([0,97,115,109,1,0,0,0,
  ...section(1,vector(types)),...section(2,vector(imports)),...section(3,vector([[5]])),
  ...section(7,vector([[...str('transform'),0,5]])),...section(10,vector([[...u(body.length),...body]]))]);
if(!WebAssembly.validate(binary))throw new Error('Compiled sample is invalid');
await writeFile(new URL('uppercase.wasm',import.meta.url),binary);
