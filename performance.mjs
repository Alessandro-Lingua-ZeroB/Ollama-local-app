import {availableParallelism,freemem,totalmem,cpus} from 'node:os';
import {execFile} from 'node:child_process';
const GiB=2**30;
export function policy(profile,threads=availableParallelism()){
  const [fraction,keep,reserve]=profile==='eco'?[.33,'45s',.25]:profile==='max'?[1,'15m',.1]:[.5,'5m',.16];
  return {threads:Math.max(1,Math.round(threads*fraction)),keep,reserve:Math.max(2*GiB,totalmem()*reserve)};
}
export function gpuType(name){
  if(/virtual|remote display|basic display/i.test(name))return 'Virtuale';
  if(/Intel.*(UHD|Iris|HD Graphics|Arc.*\d+V|Arc\(TM\) Graphics|\(R\) Graphics)|Radeon\s+(?:\d{3}M|Vega \d+|\(TM\))?\s*Graphics/i.test(name))return 'Integrata';
  if(/GeForce|Quadro|Radeon RX|Intel.*Arc.*[AB]\d{3}/i.test(name))return 'Dedicata';
  return 'GPU';
}
let devices;
function graphics(){
  if(process.platform!=='win32')return Promise.resolve([]);
  const script=String.raw`$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
try { $names=(Get-CimInstance Win32_VideoController).Name } catch {}
if (!$names) { $names=(Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' -ErrorAction SilentlyContinue).DriverDesc }
$names | Sort-Object -Unique`;
  return new Promise(ok=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:6500},(_,v)=>ok(v.trim().split(/\r?\n/).filter(Boolean).map(name=>({name,type:gpuType(name)})))));
}
export async function hardware(profile){
  const adapters=await (devices??=graphics());
  return {adapters,cpuName:cpus()[0]?.model,total:totalmem(),free:freemem(),logical:availableParallelism(),...policy(profile)};
}

// Only evict models first loaded by this server. Another client may renew a lease.
export function memoryManager(){
  const owned=new Map(),busy=new Set();
  async function start(model,size,profile,json,free=freemem()){
    if(busy.has(model))throw Object.assign(Error('Modello già in uso. Riprova tra poco.'),{status:409});
    busy.add(model);
    try{
      const ps=(await json('/api/ps',undefined,4000)).models;
      const active=new Map(ps.map(m=>[m.name,m]));
      for(const [name,lease] of owned)if(!active.has(name)||active.get(name).expires_at!==lease)owned.delete(name);
      const managed=!active.has(model)||owned.has(model);
      const p=policy(profile);
      const need=active.has(model)?0:size*1.35;
      for(const [name] of owned){
        if(busy.has(name)||!active.has(name))continue;
        if(profile!=='eco'&&free>=p.reserve+need)break;
        const old=active.get(name);
        busy.add(name);
        try{
          await json('/api/generate',{model:name,keep_alive:0,stream:false},10000);
          free+=Math.max(0,old.size-(old.size_vram||0));owned.delete(name);
        }catch{/* Ollama still enforces the expiry. */}finally{busy.delete(name)}
      }
      return {keep:free<p.reserve+need?'0s':p.keep,threads:p.threads,async finish(){
        try{
          if(managed){
            const row=(await json('/api/ps',undefined,3000)).models.find(m=>m.name===model);
            owned.delete(model);
            if(row?.expires_at)owned.set(model,row.expires_at);
          }
        }catch{}finally{busy.delete(model)}
      }};
    }catch(e){busy.delete(model);throw e}
  }
  start.busy=name=>busy.has(name);
  return start;
}

// Stop at the first line already present to the right of the insertion point.
export function insertion(output,suffix){
  const next=suffix.trimStart().split(/\r?\n/)[0]?.trimEnd();
  if(!next||next.length<4)return output;
  const lines=output.split(/\r?\n/);
  const at=lines.findIndex(line=>line.trim()===next);
  if(at>=0)return lines.slice(0,at).join('\n').trimEnd();
  if(!/^\s*\n/.test(suffix)){
    const overlap=output.lastIndexOf(suffix);
    if(overlap>=0&&overlap+suffix.length===output.length)return output.slice(0,overlap);
  }
  return output;
}
