// Shared by the preview and the server. All memory calculations use bytes.
export const GiB=2**30;
export const profiles={eco:'Risparmio',balanced:'Bilanciato',max:'Massime prestazioni'};
export function limits(profile,logical,total){
  const [fraction,keep,margin]=profile==='eco'?[.33,'45s',.25]:profile==='max'?[1,'15m',.1]:[.5,'5m',.16];
  return {threads:Math.max(1,Math.round(logical*fraction)),keep,reserve:Math.max(2*GiB,total*margin)};
}

// Count a single discrete adapter. Shared system memory is never additional VRAM.
export function graphicsMemory(hw){
  const gpu=hw?.adapters?.filter(d=>d.type==='Dedicata'&&d.vram>0).sort((a,b)=>b.vram-a.vram)[0];
  return {total:gpu?.vram||0,free:gpu?.freeVram??gpu?.vram??0,measured:gpu?.freeVram!=null,name:gpu?.name};
}

export function presets(hw){
  const ram=hw.total/GiB,v=graphicsMemory(hw).total/GiB;
  const gpu=v>=3.5,unified=hw.unified&&!gpu;
  const light=ram<11.5||(!gpu&&hw.logical<6);
  const title=gpu?'GPU dedicata':unified?'Memoria unificata':light?'CPU essenziale':ram<23?'CPU e RAM condivisa':'CPU con ampia RAM';
  const balanced=light?2048:gpu?(v>=15?16384:v>=7.5?8192:4096):unified&&ram>=15?8192:4096;
  const long=light?4096:gpu&&v<7.5?8192:ram>=23||v>=11.5?16384:8192;
  const preferred=light||!gpu&&hw.free<5*GiB?'eco':'balanced';
  return [
    ['eco','Leggero',2048,'Lascia più risorse alle altre app e rilascia il modello al cambio.'],
    ['balanced','Quotidiano',balanced,'Per conversazioni e codice, con margine per il sistema.'],
    ['max','Contesto esteso',Math.max(balanced,long),'Per documenti e repository. Può aumentare i consumi e i tempi di attesa.']
  ].map(([profile,label,ctx,detail])=>({profile,label,ctx,detail,title,recommended:profile===preferred,...limits(profile,hw.logical,hw.total)}));
}

// A deliberately conservative guide, not a benchmark. Context cost depends on architecture,
// cache type and parallelism. VRAM and RAM are tested separately, never pooled.
export function assess(m,hw,settings){
  const ctx=Math.min(settings.profiles?.[m.id]?.ctx||settings.ctx||4096,m.context||Infinity);
  const result=(level,label,bytes=0,reason='')=>({level,label,bytes,reason,ctx});
  if(m.cloud)return result('cloud','Solo cloud',0,'Richiede un servizio remoto. LamaDesk usa solo l’inferenza locale.');
  if(m.mlx&&!hw?.unified)return result('platform','Solo MLX',0,'Variante per Apple Silicon. Cerca un altro tag.');
  if(!m.size||!hw?.total)return result('unknown','Da verificare',0,!m.size?'Dimensioni non pubblicate.':'Rilevamento hardware in corso.');
  const gpu=graphicsMemory(hw);
  const {reserve}=limits(settings.profile,hw.logical,hw.total);
  const weight=m.size*1e9;
  const extra=m.mode==='embed'?.25:Math.min(.5,.10+weight/1e11)*ctx/1024+(m.caps.includes('vision')?.45:0);
  const bytes=weight*1.12+GiB*(.35+extra);
  const ramBudget=hw.total-reserve;
  // The resident part of this model is already subtracted from reported free memory.
  const ramNow=Math.min(ramBudget,hw.free+Math.max(0,(m.ram||0)-(m.vram||0))-Math.min(reserve,2*GiB));
  const vramBudget=gpu.total-Math.max(.75*GiB,gpu.total*.12);
  const vramNow=Math.min(vramBudget,gpu.free+(m.vram||0)-.5*GiB);
  if(bytes<=vramNow&&hw.free>=GiB)return result('gpu','Adatto alla GPU',bytes,gpu.measured?'Rientra nella VRAM libera stimata.':'Rientra nella VRAM totale. Memoria video libera non rilevata.');
  if(bytes<=ramNow)return result('ram',hw.unified?'Memoria unificata':'Adatto alla RAM',bytes,
    gpu.total?'Potrebbe usare anche la CPU, con risposte più lente.':hw.unified?'CPU e GPU condividono la memoria.':'Valutazione prudente per CPU. La grafica integrata condivide la RAM.');
  if(bytes<=ramBudget||bytes<=vramBudget){
    const gap=Math.min(bytes<=ramBudget?bytes-ramNow:Infinity,bytes<=vramBudget?bytes-vramNow:Infinity);
    const shortfall=gap>0?' Servono circa '+(Math.ceil(gap/GiB*10)/10).toLocaleString('it-IT')+' GiB liberi in più.':'';
    return result('tight','Libera memoria',bytes,'Chiudi altre app o libera un modello in memoria.'+shortfall);
  }
  return result('large','Molto pesante',bytes,'Supera il margine stimato su una singola GPU o sulla RAM. Valuta un tag più piccolo.');
}
export const suitable=m=>['gpu','ram'].includes(m.fit.level);
