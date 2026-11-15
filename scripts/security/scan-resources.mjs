import fs from 'node:fs';
import os from 'node:os';

export function scanResources(temporaryDirectory=os.tmpdir()) {
  const disk=fs.statfsSync(temporaryDirectory);
  const freeDiskBytes=Number(disk.bavail)*Number(disk.bsize);
  let availableMemoryBytes=null;
  try {
    const match=fs.readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/);
    if(match)availableMemoryBytes=Number(match[1])*1024;
  }catch{}
  const requiredDiskBytes=10*1024**3;
  const requiredMemoryBytes=3*1024**3;
  return {freeDiskBytes,availableMemoryBytes,requiredDiskBytes,requiredMemoryBytes,
    freeDiskGiB:Number((freeDiskBytes/1024**3).toFixed(2)),
    availableMemoryGiB:availableMemoryBytes===null?null:Number((availableMemoryBytes/1024**3).toFixed(2)),
    enoughDisk:freeDiskBytes>requiredDiskBytes,
    enoughMemory:availableMemoryBytes!==null&&availableMemoryBytes>requiredMemoryBytes};
}
