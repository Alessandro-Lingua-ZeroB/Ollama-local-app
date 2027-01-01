import {snapshot} from './registry.js';
import {matchesActivity,matchesWords,selectModels} from './guide.js';
import {assess,suitable,graphicsMemory,GiB} from './sizing.js';
import {familyName,localName} from './model-id.js';

const purposes={
  embed:['Ricerca nei testi','Indicizza documenti e trova passaggi pertinenti per significato.'],
  code:['Programmazione','Scrittura di codice, debug e revisione nel Workspace Dev.'],
  complete:['Completamento codice','Continua il codice nel punto indicato con il cursore.'],
  translate:['Traduzione','Traduci un testo tra due lingue.'],
  ocr:['Lettura documenti','Estrai il testo dalle immagini di pagine.'],
  chat:['Conversazione','Domande, sintesi e scrittura di testi.'],
  reason:['Ragionamento','Analizza problemi e confronta possibili soluzioni.'],
  decision:['Decisioni','Modello specialistico per classificare e scegliere tra alternative.'],
  speech:['Sintesi vocale','Modello specializzato in sintesi vocale. LamaDesk non genera audio.']
};
function describe(id,caps){
  const [family,tag='']=id.toLowerCase().split(':');
  const brand=['qwen','gemma','mistral','glm'].find(b=>family.includes(b))||(/nemotron/.test(family)?'nvidia':'other');
  const code=/code|starcoder|devstral|sql|codestral|granite-code/.test(family);
  const mode=caps.includes('embedding')?'embed':family==='phonon'?'speech':
    caps.includes('decision')&&!caps.includes('completion')?'decision':
    family==='translategemma'?'translate':family==='glm-ocr'?'ocr':
    code&&/(^|-)base($|-)/.test(tag)?'complete':code?'code':
    /reason|math|deepseek-r1|qwq/.test(family)?'reason':'chat';
  let [task,desc]=purposes[mode];
  if(mode==='chat'&&caps.includes('vision')){
    task='Chat e immagini';desc='Interpreta immagini e rispondi a domande sul loro contenuto.';
  }
  return {id,family,name:id,brand,task,desc,mode,caps};
}

// Keep the distributed snapshot as a fallback. Extra identifiers come only from the
// public registry. A partial response must not erase known weights or capabilities.
export function createCatalog(picks=[],extra=[]){
  const featured=new Map(picks.map(m=>[m.id,m]));
  const families=new Map(),index=new Map();
  function add(row,fresh){
    if(!row||!familyName(row.name)||!Array.isArray(row.tags))return;
    const family=families.get(row.name)||{name:row.name,caps:fresh?[]:row.caps,variants:[]};
    families.set(row.name,family);
    for(const entry of row.tags){
      if(!Array.isArray(entry))continue;
      const [tag,mb,context,flags='',min]=entry;
      if(!familyName(tag)||typeof flags!=='string')continue;
      const id=row.name+':'+tag,old=index.get(id);
      if(old&&(!fresh||!mb))continue;
      const caps=family.caps.filter(c=>c!=='vision');
      if(flags.includes('v')||old?.caps.includes('vision'))caps.push('vision');
      const item={...describe(id,caps),...featured.get(id),tag,
        size:mb/1000,min:min?min/1000:0,context:context||old?.context||0,cloud:flags.includes('c')||!localName(id),
        mlx:flags.includes('m')||!!old?.mlx,standard:flags.includes('d')||!!old?.standard,
        featured:featured.has(id),simple:tag==='latest'||/^(?:e?\d+(\.\d+)?[mbt]|[0-9]+x[0-9]+b)$/i.test(tag)};
      if(old)Object.assign(old,item);
      else {index.set(id,item);family.variants.push(item)}
    }
  }
  for(const row of snapshot)add(row,false);
  for(const row of extra)add(row,true);
  for(const m of picks)if(!index.has(m.id))index.set(m.id,{...m,family:m.id.split(':')[0]});
  function installed(entry){
    const known=index.get(entry.name);
    const caps=entry.caps?.length?entry.caps:known?.caps||[];
    const data=describe(entry.name,caps);
    const special=caps.includes('embedding')||!caps.includes('completion')&&caps.includes('decision');
    return {...known,...data,...(!special?featured.get(entry.name):null),caps,installed:true,cloud:false,
      digest:entry.digest,size:entry.size/1e9||known?.size||0,min:0,ram:entry.ram,vram:entry.vram,
      context:entry.context||known?.context,quant:entry.quant};
  }
  return {families,index,installed};
}

export function withFit(m,hw,cfg){
  return {...m,fit:assess(m,hw,cfg)};
}
const levels={gpu:6,ram:5,tight:3,unknown:2,large:1,platform:0,cloud:-1};
function rank(m,hw){
  const gpu=graphicsMemory(hw);
  const target=m.mode==='embed'?0.6:m.fit.level==='gpu'?gpu.free*.6/1e9:
    hw?.unified?hw.total*.45/1e9:Math.min((hw?.logical||8)*.55,hw?.total*.3/GiB||5);
  return levels[m.fit.level]*100+(m.installed?60:0)+(m.standard?2:0)+(m.featured?4:0)
    +(m.tag==='latest'?-14:m.simple?6:0)-Math.min(50,Math.abs((m.size||0)-target)*3);
}
const qualityTag=m=>m.simple||m.standard||m.featured;
export function bestVariant(family,local,hw,cfg,{term='',activity='',filter='',fits=false}={}){
  let best,score=-Infinity;
  for(const variant of family.variants){
    const m=local.get(variant.id)||variant;
    if(filter==='absent'&&(m.installed||m.cloud||m.mlx&&!hw?.unified)||!matchesActivity(m,activity))continue;
    if(term&&!matchesWords(term,m.id,m.name,m.brand,m.task,m.desc,m.cloud?'cloud':'',m.mlx?'mlx':'',...m.caps))continue;
    if(!term&&!qualityTag(m)&&!m.installed&&best&&qualityTag(best)&&suitable(best))continue;
    const row=withFit(m,hw,cfg);
    if(fits&&!suitable(row))continue;
    const exact=term&&m.id.toLowerCase()===term.toLowerCase();
    const value=rank(row,hw)+(exact?2000:0)+(!qualityTag(m)&&!m.installed?-80:0);
    if(value>score){best=row;score=value}
  }
  return best;
}

// Show every installed model, but only one suggested download per family.
// The tag picker always includes the full list, including specialized variants.
export function browse(catalog,models,favorites,hw,cfg,options){
  const {page,filter,term,activity,fits}=options;
  const all=page==='home',local=new Map(models.filter(m=>m.installed).map(m=>[m.id,m]));
  let pool=[...local.values()];
  if(page==='fav')pool=[...favorites].map(id=>local.get(id)||catalog.index.get(id)).filter(Boolean);
  if(page==='ram')pool=pool.filter(m=>m.ram);
  const shown=selectModels(pool,options).map(m=>withFit(m,hw,cfg)).filter(m=>!fits||suitable(m));
  if(all&&filter!=='installed'){
    const seen=new Set(shown.map(m=>m.family));
    for(const f of catalog.families.values()){
      if(seen.has(f.name))continue;
      if(!f.variants.length&&!fits&&!activity&&matchesWords(term,f.name)){
        shown.push(withFit({...describe(f.name,[]),pending:true,desc:'Aggiorna i tag di questa famiglia per scegliere una variante.'},hw,cfg));
        continue;
      }
      const row=bestVariant(f,local,hw,cfg,{term,activity,filter,fits});
      if(row)shown.push(row);
    }
  }
  if(options.order==='default'||!options.order){
    const score=m=>Number(!!m.installed)*100+levels[m.fit.level]*5+Number(!!m.featured);
    return shown.sort((a,b)=>score(b)-score(a));
  }
  return selectModels(shown,{order:options.order,chats:options.chats});
}

// First download for a PC without models. Reuse the chat suggestion. When free memory
// only allows a model under 1 GB, size it on the whole PC and let the fit label ask to
// close other apps: the download outlives a busy moment.
export function firstModel(catalog,hw,cfg){
  const chat=machine=>recommendations(catalog,[],machine,cfg).find(r=>r.task==='Chat')?.model;
  const now=hw?.total?chat(hw):null;
  const model=now?.size>=1||!hw?.total?now:chat({...hw,free:hw.total})||now;
  return model?withFit(model,hw,cfg):null;
}

export function recommendations(catalog,models,hw,cfg){
  if(!hw?.total)return [];
  const local=new Map(models.filter(m=>m.installed).map(m=>[m.id,m]));
  const used=new Set();
  const groups=[
    ['Chat',['qwen3.5','gemma4','qwen3','llama3.2','gemma3','smollm2']],
    ['Codice',['qwen2.5-coder','qwen3-coder','codegemma','devstral-small-2','granite-code']],
    ['Immagini',['gemma3','qwen3.5','gemma4','ministral-3','llava','moondream']],
    ['Ricerca',['qwen3-embedding','embeddinggemma','nomic-embed-text','all-minilm']]
  ];
  return groups.flatMap(([task,ids])=>{
    // Include installed community models and look beyond the starting list for
    // suitable variants. Prefer supported chat/instruct tags over raw base weights.
    const byTask=m=>task==='Codice'?m.mode==='code':task==='Ricerca'?m.mode==='embed':
      task==='Immagini'?m.mode==='chat'&&m.caps.includes('vision'):m.mode==='chat';
    const candidates=[...local.values()].filter(byTask).map(m=>withFit(m,hw,cfg)).filter(suitable);
    for(const f of catalog.families.values()){
      if(used.has(f.name)||task==='Chat'&&!ids.includes(f.name))continue;
      const variants=f.variants.filter(m=>byTask(m)&&!m.cloud&&!/(?:^|-)(?:base|text|pretrain)(?:-|$)/i.test(m.tag));
      if(!variants.length)continue;
      const row=bestVariant({variants},local,hw,cfg,{fits:true});
      if(row&&byTask(row))candidates.push(row);
    }
    const score=m=>rank(m,hw)+(ids.includes(m.family)?24:0)+(qualityTag(m)?12:0);
    const model=candidates.filter(m=>!used.has(m.family)).sort((a,b)=>score(b)-score(a))[0];
    if(!model)return [];
    used.add(model.family);
    return [{task,model}];
  });
}
