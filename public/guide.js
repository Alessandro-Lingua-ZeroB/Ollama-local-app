// Shared by the library, the model picker and the composer. Never sends a request.
export const activities = [
  ['chat', 'Conversazione'], ['code', 'Codice'], ['vision', 'Immagini'],
  ['audio', 'Audio'], ['thinking', 'Ragionamento'], ['translate', 'Traduzione'],
  ['ocr', 'OCR'], ['embed', 'Ricerca nei testi']
];
export const specialized = ['complete','embed','ocr','translate','decision','speech'];

export function matchesActivity(m,key) {
  switch(key) {
    case 'chat': return !specialized.includes(m.mode);
    case 'code': return ['code','complete'].includes(m.mode) || /coder|codegemma/i.test(m.id);
    case 'vision': case 'audio': case 'thinking': return m.caps.includes(key);
    case '': return true;
    default: return m.mode===key;
  }
}
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
export function matchesWords(query, ...values) {
  const text=normalize(values.join(' '));
  return normalize(query.trim()).split(/\s+/).every(word=>text.includes(word));
}

export function selectModels(pool,{term='',activity='',filter='all',order='default',chats=[]}={}) {
  const rows=pool.filter(m=>{
    if(filter!=='all' && !!m.installed!==(filter==='installed'))return false;
    if(!matchesActivity(m,activity))return false;
    const tags=activities.filter(([key])=>matchesActivity(m,key)).map(([,label])=>label);
    return matchesWords(term,m.id,m.name,m.brand,m.task,m.desc,...m.caps,...tags);
  });
  const used=new Map();
  if(order==='recent')for(const c of chats){
    if(!c.private&&!c.trash)used.set(c.model,Math.max(used.get(c.model)||0,c.updated||0));
  }
  const installed=(a,b)=>Number(!!b.installed)-Number(!!a.installed);
  return rows.sort((a,b)=>{
    switch(order) {
      case 'name': return a.name.localeCompare(b.name,'it',{numeric:true});
      case 'small': return a.size-b.size;
      case 'large': return b.size-a.size;
      case 'recent': return (used.get(b.id)||0)-(used.get(a.id)||0)||installed(a,b);
      default: return installed(a,b);
    }
  });
}

// Keep validation identical for button, keyboard and programmatic sends.
// "switchable" issues can be resolved without modifying the draft.
export function draftIssue(m,text,files=[],src='it',dst='en') {
  const issue=(message,switchable=false)=>({message,switchable});
  if(text.length>48000)return issue('Oltre 48.000 caratteri. Salva il testo come documento e allegalo.');
  if(files.some(f=>f.type==='wav')&&(files.length!==1||text.trim()))
    return issue('Per trascrivere lascia un solo WAV e rimuovi il testo.');
  if(!m?.installed)return issue('Modello non disponibile.',true);
  if(files.some(f=>f.type==='image')&&!m.caps.includes('vision'))
    return issue('Questo modello non legge le immagini.',true);
  if(files.some(f=>f.type==='wav')&&!m.caps.includes('audio'))
    return issue('Questo modello non trascrive i file WAV.',true);
  if(m.mode==='embed'&&(!files.length||files.some(f=>f.type!=='text')||!text.trim()))
    return issue('Per la ricerca allega un testo e scrivi una domanda.');
  if(m.mode==='ocr'&&(!files.length||files.some(f=>f.type!=='image')))
    return issue('Per l’OCR allega solo immagini di pagine.');
  if(m.mode==='translate'&&src===dst)return issue('Scegli lingue diverse.');
  return null;
}

export function alternatives(pool,text,files) {
  return pool.filter(m=>!specialized.includes(m.mode)&&!draftIssue(m,text,files));
}

export function keepRecent(list,{root,name,branch}) {
  const key=path=>/^[a-z]:[\\/]/i.test(path)?path.replaceAll('/','\\').replace(/\\+$/,'').toLowerCase():path;
  const current=key(root);
  return [{root,name,branch},...list.filter(item=>key(item.root)!==current)].slice(0,5);
}
