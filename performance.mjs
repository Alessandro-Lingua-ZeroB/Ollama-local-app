import {availableParallelism,freemem,totalmem,cpus} from 'node:os';
import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {limits} from './public/sizing.js';
export function policy(profile,threads=availableParallelism()){
  return limits(profile,threads,totalmem());
}
export function gpuType(name){
  if(/virtual|remote display|basic display/i.test(name))return 'Virtuale';
  if(/Intel.*(UHD|Iris|HD Graphics|Arc.*\d+V|Arc\(TM\) Graphics|\(R\) Graphics)|Radeon\s+(?:\d{3}M|Vega \d+|\(TM\))?\s*Graphics/i.test(name))return 'Integrata';
  if(/GeForce|Quadro|NVIDIA.*(RTX|Tesla)|Radeon (RX|Pro)|Intel.*Arc.*[AB]\d{3}/i.test(name))return 'Dedicata';
  return 'GPU';
}
let devices;
function output(file,args,timeout){
  return new Promise(ok=>execFile(file,args,{windowsHide:true,timeout},(err,v)=>ok(err?'':v.trim())));
}
async function windowsAdapters(){
  if(process.platform!=='win32')return [];
  // AdapterRAM in Win32_VideoController is only 32 bits. Read the driver's 64-bit
  // value instead and use only entries that match a present adapter.
  const script=String.raw`[Console]::OutputEncoding=[Text.Encoding]::UTF8
$keys=Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' -ErrorAction SilentlyContinue
try { $names=(Get-CimInstance Win32_VideoController -ErrorAction Stop).Name } catch {}
if (!$names) { $names=$keys.DriverDesc }
$names | Sort-Object -Unique | ForEach-Object {
  $desc=$_
  $size=($keys | Where-Object { $_.DriverDesc -eq $desc } | Select-Object -First 1).'HardwareInformation.qwMemorySize'
  if ($size -is [byte[]] -and $size.Length -eq 8) { $size=[BitConverter]::ToUInt64($size,0) }
  Write-Output "$desc|$size"
}`;
  const rows=await output('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],6500);
  return rows.split(/\r?\n/).filter(Boolean).map(row=>{
    const [name,size]=row.split('|'),type=gpuType(name);
    return {name,type,vram:type==='Dedicata'&&Number(size)>0?Number(size):0};
  });
}
export function mergeGraphics(adapters,csv){
  const merged=adapters.map(a=>({...a}));
  for(const row of csv.split(/\r?\n/)){
    const [name,total,free]=row.split(/,\s*/);
    if(!name||!(Number(total)>0))continue;
    const gpu={name,type:'Dedicata',vram:Number(total)*2**20};
    if(Number(free)>=0&&Number(free)<=Number(total))gpu.freeVram=Number(free)*2**20;
    const existing=merged.find(a=>a.name===name&&a.freeVram==null);
    if(existing)Object.assign(existing,gpu);else merged.push(gpu);
  }
  return merged;
}
let lastSample=0,sample;
async function graphics(){
  const adapters=await (devices??=windowsAdapters());
  if(process.platform==='darwin'||(adapters.length&&!adapters.some(a=>/NVIDIA/i.test(a.name))))return adapters;
  if(!sample||Date.now()-lastSample>=10000){
    const smi=process.platform==='win32'?join(process.env.SystemRoot||'C:\\Windows','System32','nvidia-smi.exe'):'/usr/bin/nvidia-smi';
    sample=output(smi,['--query-gpu=name,memory.total,memory.free','--format=csv,noheader,nounits'],2500);
    lastSample=Date.now();
  }
  return mergeGraphics(adapters,await sample);
}
export async function hardware(profile){
  const adapters=await graphics();
  const unified=process.platform==='darwin'&&(process.arch==='arm64'||/Apple M/.test(cpus()[0]?.model));
  return {adapters,unified,cpuName:cpus()[0]?.model,total:totalmem(),free:freemem(),logical:availableParallelism(),...policy(profile)};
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
