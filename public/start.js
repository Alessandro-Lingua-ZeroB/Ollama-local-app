import {esc} from './render.js';
import {matchesWords,selectModels} from './guide.js';

const draft=c=>!!(c.draft?.trim()||c.files?.length);
const filters=[['recent','Recenti'],['draft','Bozze'],['star','Preferite'],['mark','Segnalibri']];

export function recentChats(chats,scope='recent',term=''){
  const result=[];
  const visible=chats.filter(c=>!c.private&&!c.trash&&!c.archived)
    .sort((a,b)=>(b.updated||0)-(a.updated||0));
  for(const c of visible){
    if(scope==='draft'&&!draft(c)||scope==='star'&&!c.star)continue;
    if(scope==='mark'){
      for(let i=c.messages.length-1;i>=0&&result.length<30;i--){
        const m=c.messages[i];
        if(m.mark)result.push({c,mark:i,preview:m.content.slice(0,125).replace(/\s+/g,' ')});
      }
    }else if(matchesWords(term,c.title,c.tag,c.model))result.push({c});
    if(result.length>=30)break;
  }
  return result;
}

export function startModels(models,favorites,preferred,term=''){
  const score=m=>Number(m.id===preferred)*8+Number(favorites.has(m.id))*4+Number(!!m.ram)*2+Number(m.mode==='code');
  return selectModels(models,{filter:'installed',term}).sort((a,b)=>score(b)-score(a));
}

const action=(a,text,id='',cls='')=>'<button type="button" class="'+cls+'" data-do="'+a+'" data-id="'+esc(id)+'">'+text+'</button>';
const detail=(title,sub)=>'<span class="ds-detail"><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>';
const visit=(repo,content,target='',cls='ds-row')=>'<button type="button" class="'+cls+'" data-do="visit" data-id="'+esc(repo.root)+'" data-target="'+target+'" title="'+esc(repo.root)+'">'+content+'</button>';
const empty=(text,button)=>'<div class="ds-empty"><p>'+esc(text)+'</p>'+button+'</div>';
function dateLabel(t,lang){
  if(!Number.isFinite(t))return '';
  const d=new Date(t);
  if(!Number.isFinite(d.getTime()))return '';
  const today=d.toDateString()===new Date().toDateString();
  return new Intl.DateTimeFormat(lang,today?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short'}).format(d);
}

export function startView({icon,logo,repos,chats,models,favorites,preferred,term='',scope='recent',lang='it',online}){
  const head=(symbol,title,extra='')=>'<div class="ds-head">'+icon(symbol)+'<h2>'+esc(title)+'</h2>'+extra+'</div>';
  const group=(title,rows)=>rows.length?'<section class="ds-group"><h2>'+title+'</h2>'+rows.join('')+'</section>':'';
  const query=term.trim();
  const threads=recentChats(chats,query?'recent':scope,query);
  const local=startModels(models,favorites,preferred,query);
  const thread=({c,mark,preview})=>{
    const marked=mark!==undefined;
    const note=marked?preview:[draft(c)?'Bozza':'',c.tag,models.find(m=>m.id===c.model)?.name||c.model].filter(Boolean).join(' · ');
    return action(marked?'jump':'resume',icon(marked||c.star?'star':draft(c)?'edit':'chat')+
      detail(c.title,note)+'<small>'+esc(dateLabel(c.updated,lang))+'</small>',marked?c.id+':'+mark:c.id,'ds-row');
  };
  const model=m=>action('start',logo(m)+detail(m.name,[m.id===preferred?'Predefinito':'',m.ram?'In memoria':m.task].filter(Boolean).join(' · '))+
    icon(favorites.has(m.id)?'star':'arrow'),m.id,'ds-row ds-model');
  const project=r=>visit(r,icon('folder')+detail(r.name,r.root)+'<small class="ds-branch">'+esc(r.branch)+'</small>'+icon('right'));
  if(query){
    const matches=repos.filter(r=>matchesWords(query,r.name,r.root,r.branch)).map(project);
    const rows=group('Repository',matches)+group('Conversazioni',threads.map(thread))+group('Modelli installati',local.map(model));
    return '<div class="ds-search">'+head('search','Risultati',action('resetStart','Azzera'))+
      (rows||empty('Nessuna corrispondenza tra i nomi. Puoi cercare anche nel testo dei messaggi.',action('search','Cerca nelle chat','','soft')))+'</div>';
  }
  const repo=repos[0];
  let projectBody;
  if(repo){
    const meta=repo.active?[repo.running?'Operazione in corso':'',repo.drafts?repo.drafts+(repo.drafts===1?' bozza':' bozze'):'',
      repo.proposal?'Proposta pronta':repo.plan?'Piano in corso':'',repo.file||repo.view].filter(Boolean).join(' · '):repo.root;
    projectBody='<div class="ds-project"><div class="ds-label">'+icon('branch')+esc(repo.branch)+
      '<span>'+(repo.active?'Aperta':'Ultima apertura')+'</span></div>'+
      visit(repo,detail(repo.name,meta)+icon('arrow'),'','ds-primary')+
      '<div class="ds-links">'+[['Agente','spark'],['Git','branch'],['Test','play']].map(([name,symbol])=>
        visit(repo,icon(symbol)+name+(repo.active&&name==='Git'?' · '+repo.changes:''),name,'ds-tool')).join('')+'</div></div>'+
      (repo.active?'<p class="ds-hint">Il progetto è aperto in Workspace Dev. Chiudilo per cambiare repository.</p>':
        '<div class="ds-repos">'+repos.slice(1).map(project).join('')+'</div>');
  }else{
    projectBody='<div class="ds-project ds-first">'+icon('code')+'<h3>Programma con Ollama</h3><p>Apri una cartella Git per esplorare il codice, rivedere le modifiche e preparare i test.</p>'+
      action('work','Apri repository '+icon('arrow'),'','ds-tool')+'</div>';
  }
  const tabs='<div class="ds-tabs" role="group" aria-label="Filtra conversazioni recenti">'+filters.map(([id,label])=>
    '<button type="button" data-do="startFilter" data-id="'+id+'" aria-pressed="'+(id===scope)+'">'+label+'</button>').join('')+'</div>';
  const blank={recent:'Qui ritroverai le tue conversazioni salvate.',draft:'Non hai bozze da riprendere.',star:'Aggiungi una chat alle preferite per ritrovarla qui.',mark:'Salva un messaggio nei segnalibri per riaprirlo da qui.'};
  const content=threads.length?'<div class="ds-threads">'+threads.map(thread).join('')+'</div>':
    empty(blank[scope],scope==='recent'?action('new',icon('plus')+' Nuova chat','','soft'):action('startFilter','Mostra recenti','recent','soft'));
  return '<div class="ds-pair"><section class="ds-card">'+head('code','Workspace Dev',action('work',repo?.active?'Riprendi':'Apri workspace'))+projectBody+'</section>'+
    '<section class="ds-card">'+head('chat','Conversazioni',action('search','Cerca nelle chat'))+tabs+content+'</section></div>'+
    '<section class="ds-models">'+head('box','Modelli locali',action('home','Libreria '+icon('right')))+
    (local.length?'<div class="ds-grid">'+local.slice(0,3).map(model).join('')+'</div>':
      empty(online?'Non ci sono modelli installati.':'Ollama è offline. Puoi comunque aprire le chat e i file locali.',online?action('home','Esplora i modelli','','soft'):action('reconnect','Riprova','','soft')))+'</section>';
}
