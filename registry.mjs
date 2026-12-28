import {familyName} from './public/model-id.js';

const invalid=()=>{throw Object.assign(Error('Elenco non leggibile. Rimane disponibile il catalogo locale.'),{status:502})};

// Ollama's /api/tags lists the models on one server, not the public library.
// Extract identifiers from links, never render the remote HTML or follow its URLs.
export function parseRegistry(html,name=''){
  const rows=new Map();
  for(const match of html.matchAll(/<a\b[^>]*?\shref\s*=\s*["'](?:https:\/\/ollama\.com)?\/library\/([a-z0-9._-]+)(?:(?::|%3a)([a-z0-9._-]+))?["'][^>]*>([\s\S]*?)<\/a\s*>/gi)){
    const [,family,tag,body]=match;
    if(!familyName(family))continue;
    if(!name){
      if(!tag)rows.set(family,{name:family,tags:[]});
      continue;
    }
    if(family!==name||!familyName(tag))continue;
    const text=body.replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ');
    const sizes=[...text.matchAll(/\b(\d+(?:\.\d+)?)\s*([MGT])B\b/gi)]
      .map(([,s,u])=>Math.round(Number(s)*({M:1,G:1000,T:1e6}[u.toUpperCase()])));
    // "270m" can be a parameter count in a tag. Use the context field,
    // or the value following the size in a compact row, never the tag.
    const ctx=text.match(/\b(\d+(?:\.\d+)?)\s*([KM]?)\s+context\b/i)
      ||text.match(/(?:\d\s*[MGT]B|\bUsage)\s*(?:[•·|]\s*)?(\d+(?:\.\d+)?)\s*([KM]?)\b/i)
      ||text.match(/\s(\d+(?:\.\d+)?)\s*([KM])\s+(?:Text|Image|Audio)\b/i);
    const cloud=/(^|[.-])cloud($|[.-])/i.test(tag)||/\bUsage\b/i.test(text);
    const flags=(cloud?'c':'')+(/\bMLX\b/i.test(text)?'m':'')+(/\bImage\b/i.test(text)?'v':'');
    const mb=sizes.length?Math.max(...sizes):0;
    const context=ctx?Math.round(Number(ctx[1])*({'':1,K:1024,M:1048576}[ctx[2].toUpperCase()])):0;
    // The mobile and desktop links can carry different subsets of metadata.
    const prev=rows.get(tag);
    const combined=[...new Set((prev?.[3]||'')+flags)].sort().join('');
    rows.set(tag,[tag,mb||prev?.[1]||0,context||prev?.[2]||0,combined,
      sizes.length>1?Math.min(...sizes):mb?0:prev?.[4]||0]);
  }
  if(rows.size<(name?1:20)||rows.size>5000)invalid();
  return name?[{name,tags:[...rows.values()]}]:[...rows.values()];
}

export async function fetchRegistry(name,signal){
  if(name!==''&&!familyName(name))invalid();
  const url='https://ollama.com/library'+(name?'/'+name+'/tags':'');
  let html='';
  try{
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
    if(!response.ok)invalid();
    const decoder=new TextDecoder();
    for await(const part of response.body){
      html+=decoder.decode(part,{stream:true});
      if(html.length>8*1024*1024)invalid();
    }
    html+=decoder.decode();
  }catch{
    throw Object.assign(Error('Impossibile aggiornare da ollama.com. Puoi usare il catalogo offline o inserire un tag.'),{status:502});
  }
  return parseRegistry(html,name);
}
