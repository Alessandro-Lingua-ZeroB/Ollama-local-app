import {createCatalog,browse,recommendations,withFit,bestVariant} from './catalog.js';
import {presets,profiles,graphicsMemory,GiB,suitable} from './sizing.js';
import {canonical,localName} from './model-id.js';

export function explorer({picks,settings,models,stars,render,api,save,read,store,toast,dialog,form,close,btn,icon,action,esc,fmt,update,online,transfer}){
  const $=s=>document.querySelector(s);
  const gib=n=>(n/GiB).toLocaleString('it-IT',{maximumFractionDigits:1})+' GiB';
  const tokens=n=>n>=1024?+(n/1024).toFixed(1)+'K':String(n);
  const size=m=>m.size?(m.min&&m.min!==m.size?fmt(m.min)+' - ':'')+fmt(m.size):'Peso sconosciuto';
  const local=()=>new Map(models().filter(m=>m.installed).map(m=>[m.id,m]));
  let extras=read('registry-public',[]);
  let cat=createCatalog(picks,extras),hw,detecting,failed=false,updating=false;
  let fits=false,limit=24,previous='',variantTerm='',onlyFit=false;
  const info=id=>local().get(id)||cat.index.get(id);
  const family=m=>cat.families.get(m.family);
  const chip=m=>'<span class="mc-fit" data-level="'+m.fit.level+'" title="'+esc(m.fit.reason)+'">'+m.fit.label+'</span>';
  const badge=m=>chip(m)+(family(m)?.variants.length?'<button class="mc-link" data-do="mc-tags" data-id="'+esc(m.family)+'">'+family(m).variants.length+' tag '+icon('right')+'</button>':'');
  const label=(key,title,id='',cls='soft')=>'<button class="'+cls+'" data-do="mc-'+key+'" data-id="'+esc(id)+'">'+icon(key==='add'?'plus':key==='sync'?'refresh':'sliders')+title+'</button>';
  function hardwareText(){
    if(!hw)return failed?'Hardware non disponibile':'Rilevamento hardware…';
    const gpu=graphicsMemory(hw);
    return gib(hw.free)+' liberi su '+gib(hw.total)+' di RAM · '+hw.logical+' thread'+
      (gpu.total?' · '+gib(gpu.total)+' di VRAM':hw.unified?' · Memoria unificata':' · Stima su CPU');
  }
  async function detect(){
    if(detecting)return detecting;
    detecting=(async()=>{
      try{
        hw=await (await api('/desk',{op:'stats',hardware:true,profile:settings().profile})).json();
        if(!(hw?.total>0))throw Error();
        failed=false;
      }catch{hw=null;failed=true;fits=false}
      finally{detecting=null;render()}
    })();
    return detecting;
  }
  function advisor(active){
    const box=$('#advisor');box.hidden=!active;
    if(!active)return;
    const cfg=settings();
    const rec=recommendations(cat,models(),hw,cfg);
    const buttons=rec.map(({task,model:m})=>'<button data-do="info" data-id="'+esc(m.id)+'" title="'+esc(m.fit.reason)+'">'+
      '<span>'+icon(({Chat:'chat',Codice:'code',Immagini:'vision',Ricerca:'search'})[task])+task+'</span>'+
      '<strong>'+esc(m.id)+'</strong><small>'+(m.installed?'Installato':fmt(m.size))+' · '+gib(m.fit.bytes)+' stimati</small></button>').join('');
    update(box,'<div class="mc-top"><div class="mc-hw">'+icon('cpu')+'<div><strong>Consigli per il tuo PC</strong><small>'+esc(hardwareText())+'</small></div></div>'+
      label('presets','Profili PC')+'</div>'+
      (buttons?'<div class="mc-picks">'+buttons+'</div>':hw?'<small>Memoria disponibile limitata. Prova il profilo Leggero o libera RAM.</small>':'')+
      '<div class="mc-actions">'+(hw?'<button data-do="mc-fit" aria-pressed="'+fits+'">'+icon('ok')+'Adatti adesso</button>':'')+
      '<div class="spacer"></div>'+label('add','Aggiungi da tag','','mc-link')+label('sync',updating?'Aggiornamento…':'Aggiorna elenco','','mc-link')+'</div>');
  }
  function results(options){
    const key=JSON.stringify({...options,chats:undefined,fits});
    if(previous!==key){limit=24;previous=key}
    const rows=browse(cat,models(),stars(),hw,settings(),{...options,fits:options.page==='home'&&fits});
    $('#moreModels').hidden=rows.length<=limit;
    $('#moreModels').textContent='Mostra altri '+Math.min(24,Math.max(0,rows.length-limit))+' modelli';
    return {rows:rows.slice(0,limit),count:rows.length};
  }
  function summary(model){
    const m=withFit(model,hw,settings()),{fit}=m;
    return '<div class="mc-detail">'+chip(m)+'<b>'+esc(m.id)+'</b><small>'+
      [m.cloud?'':size(m),m.quant,m.context?tokens(m.context)+' contesto massimo':'',
        fit.bytes?'≈ '+gib(fit.bytes)+' in memoria con '+tokens(fit.ctx)+' token':''].filter(Boolean).map(esc).join(' · ')+
      '</small><p>'+esc(fit.reason)+'</p></div>';
  }
  function network(){
    dialog('Rete a consumo attiva','<p>I download e l’aggiornamento online del catalogo sono bloccati. Disattiva «Rete a consumo» nelle impostazioni e ripeti l’operazione.</p>'+
      '<div class="buttons">'+btn('settings','Apri impostazioni')+btn('close','Resta offline')+'</div>');
  }
  function details(m){
    const blocked=m.cloud||m.mlx&&!hw?.unified;
    return summary(m)+'<div class="buttons">'+(family(m)?.variants.length?btn('mc-tags','Tutti i tag',m.family):'')+
      (!m.installed&&!blocked?btn('install','Scarica',m.id)+btn('copy','Copia comando',m.id):'')+'</div>';
  }
  function tags(name,keep=false){
    const f=cat.families.get(name);
    if(!f)return;
    if(!keep){variantTerm='';onlyFit=false}
    const cfg=settings(),installed=local(),best=bestVariant(f,installed,hw,cfg);
    dialog(name+' · '+f.variants.length+' tag',
      (best?summary(best):'<p>Nuova famiglia. Aggiorna i tag per leggere le varianti pubblicate da Ollama.</p>')+
      '<div class="mc-search"><input type="search" id="mcTagSearch" aria-label="Filtra tag" placeholder="Filtra per tag, taglia o quantizzazione" value="'+esc(variantTerm)+'">'+
      (hw?'<button class="soft" id="mcFilter" aria-pressed="'+onlyFit+'">Adatti adesso</button>':'')+
      label('sync','Aggiorna tag',name)+'</div><small id="mcCount" role="status"></small><div class="mc-list" id="mcRows"></div>'+
      '<small>Il peso è quello pubblicato da Ollama. La memoria stimata include il contesto. Le prestazioni effettive dipendono anche dai driver e dal modello.</small>',true);
    function draw(){
      const words=variantTerm.toLowerCase().trim().split(/\s+/);
      const rows=f.variants.filter(m=>words.every(w=>m.id.toLowerCase().includes(w))).map(m=>withFit(installed.get(m.id)||m,hw,cfg))
        .filter(m=>!onlyFit||suitable(m)).sort((a,b)=>Number(b.id===best?.id)-Number(a.id===best?.id)||Number(!!b.installed)-Number(!!a.installed));
      $('#mcCount').textContent=rows.length+' varianti · '+hardwareText();
      $('#mcRows').innerHTML=rows.map(m=>{
        const block=m.cloud||m.mlx&&!hw?.unified;
        const specs=[!m.cloud&&size(m),m.context&&tokens(m.context)+' contesto',m.fit.bytes&&'≈ '+gib(m.fit.bytes)+' in memoria'].filter(Boolean);
        return '<div class="mc-variant"><div><b>'+esc(m.tag)+'</b>'+(m.installed?' · Installato':m.id===best?.id&&suitable(m)?' · Consigliato':'')+'<small>'+specs.join(' · ')+'</small></div>'+chip(m)+
          (block?'<span></span>':'<div>'+action('copy','copy','Copia comando per '+m.id,m.id)+
            (m.installed?btn('start','Apri',m.id):btn('install','Scarica',m.id))+'</div>')+'</div>';
      }).join('')||'<p>Nessun tag per questi filtri.</p>';
      $('#mcRows').scrollTop=0;
    }
    const input=$('#mcTagSearch');input.oninput=()=>{variantTerm=input.value;draw()};
    if(hw)$('#mcFilter').onclick=e=>{onlyFit=!onlyFit;e.currentTarget.setAttribute('aria-pressed',String(onlyFit));draw()};
    draw();input.focus();
  }
  function presetDialog(){
    if(!hw)return dialog('Profili PC','<p>Hardware non rilevato. Puoi riprovare o configurare i parametri manualmente.</p>'+btn('mc-retry','Riprova')+btn('settings','Impostazioni'));
    const cfg=settings(),rows=presets(hw),gpu=graphicsMemory(hw);
    const cards=rows.map(p=>{
      const active=cfg.profile===p.profile&&cfg.ctx===p.ctx;
      const examples=recommendations(cat,models(),hw,{...cfg,ctx:p.ctx,profile:p.profile}).slice(0,2);
      return '<section class="mc-preset'+(p.recommended?' recommended':'')+'">'+
        '<small>'+(p.recommended?'Consigliato per il PC':profiles[p.profile])+'</small><h3>'+p.label+'</h3>'+
        '<p>'+p.detail+'</p><dl>'+[['Contesto',tokens(p.ctx)+' token'],['Thread CPU',p.threads+' / '+hw.logical],['Rilascio',p.keep],['Riserva RAM',gib(p.reserve)]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+
        '</dl><small>'+esc(examples.map(x=>x.model.id).join(' · ')||'Poca memoria libera')+'</small>'+
        (active?'<button class="soft" disabled>In uso</button>':btn('mc-apply','Applica',p.profile,p.recommended?'primary':'soft'))+'</section>';
    }).join('');
    dialog('Profili per questo PC','<div class="mc-detail"><b>'+rows[0].title+'</b><small>'+esc(hw.cpuName)+' · '+esc(hardwareText())+
      '</small><small>'+esc(hw.adapters.filter(a=>a.type!=='Virtuale').map(a=>a.name).join(' · ')||'Nessuna GPU rilevata')+
      (gpu.measured?' · '+gib(gpu.free)+' di VRAM liberi':'')+'</small></div><div class="mc-presets">'+cards+
      '</div><p>In uso · '+profiles[cfg.profile]+' · '+tokens(cfg.ctx)+' token. Il profilo cambia i valori generali. Restano valide le impostazioni dei singoli modelli e assistenti. Ollama decide come usare la GPU.</p>'+
      '<div class="buttons">'+(cfg.previousPreset?btn('mc-undo','Ripristina configurazione precedente'):'')+btn('lab','Risorse e benchmark')+btn('mc-retry','Rileva di nuovo')+'</div>',true);
  }
  async function apply(key){
    const cfg=settings(),before={profile:cfg.profile,ctx:cfg.ctx};
    const target=key?presets(hw).find(p=>p.profile===key):cfg.previousPreset;
    if(!target)return;
    const prev=cfg.previousPreset;
    if(key)cfg.previousPreset=before;else delete cfg.previousPreset;
    Object.assign(cfg,{profile:target.profile,ctx:target.ctx});
    try{await save()}catch(e){Object.assign(cfg,before,{previousPreset:prev});throw e}
    render();presetDialog();toast(key?'Profilo applicato':'Configurazione ripristinata');
  }
  function manual(term){
    dialog('Aggiungi da tag','<form id="mcManual"><label>Nome del modello o tag completo<input id="mcId" autocomplete="off" spellcheck="false" required maxlength="300" placeholder="es. qwen3:8b" value="'+esc(term)+'"></label>'+
      '<p>Accetta anche autore/modello:tag dal registro Ollama. Se ometti il tag viene usato latest. Verifica l’autore dei modelli della community.</p>'+
      '<button class="primary">Verifica modello</button></form>');
    $('#mcManual').onsubmit=e=>{
      e.preventDefault();
      const raw=$('#mcId').value.trim(),id=canonical(raw);
      if(!localName(id))return toast('Usa un nome locale valido, senza URL o tag cloud.');
      const m=info(id),f=cat.families.get(raw.split(':')[0]);
      if(m?.installed)return dialog(id,summary(m)+btn('start','Apri',id));
      if(!m&&f?.variants.length&&(f.variants.every(x=>x.cloud)||!raw.includes(':')))return tags(f.name);
      confirmInstall(id);
    };
    $('#mcId').focus();
  }
  function confirmInstall(id){
    const m=info(id);
    if(!localName(id)||m?.cloud||m?.mlx&&!hw?.unified)return toast('Variante non disponibile per questo PC.');
    if(settings().metered)return network();
    if(!online())return dialog('Ollama offline','<p>Avvia Ollama e aggiorna la libreria prima di scaricare.</p>'+btn('reconnect','Riconnetti'));
    form('Conferma download',(m?summary(m):'<b>'+esc(id)+'</b><p>Tag non presente nel catalogo. Dimensioni e compatibilità da verificare con Ollama.</p>')+
      '<p>Ollama scaricherà questa variante da Internet. Controlla lo spazio libero su disco prima di procedere.</p>'+btn('copy','Copia comando',id),
      ()=>{transfer('/install',{model:id,confirm:id}).catch(e=>toast(e.message))},'Scarica ora');
  }
  function sync(name){
    if(settings().metered)return network();
    if(updating)return;
    const when=read('registry-date','');
    form(name?'Aggiorna i tag di '+name:'Aggiorna elenco',
      '<p>Contatta ollama.com per leggere '+(name?'i tag pubblicati per questa famiglia':'i nomi delle famiglie pubblicate')+'. Non verrà scaricato alcun modello. I dati del PC e le tue chat restano locali.</p>'+
      '<small>'+(when?'Ultimo controllo delle famiglie · '+esc(when):'Catalogo incluso · 28 dicembre 2026')+'</small><small id="mcSync"></small>',
      async()=>{
        const el=$('#mcSync');el.textContent='Lettura del catalogo…';updating=true;
        try{
          const {rows}=await (await api('/registry',{family:name,confirm:true})).json();
          const map=new Map(extras.map(r=>[r.name,r]));
          for(const row of rows){
            const cached=map.get(row.name);
            if(!name&&cat.families.has(row.name))continue;
            const tags=new Map(cached?.tags.map(t=>[t[0],t]));
            for(const t of row.tags)tags.set(t[0],t);
            map.set(row.name,{name:row.name,tags:[...tags.values()]});
          }
          extras=[...map.values()];cat=createCatalog(picks,extras);
          store('registry-public',extras);
          if(!name)store('registry-date',new Date().toLocaleString('it-IT'));
          if(el.isConnected&&$('#modal').open){
            if(name)tags(name,true);
            else {close();toast(rows.length+' famiglie verificate')}
          }
        }finally{updating=false;render();if(el.isConnected)el.textContent=''}
      },'Aggiorna da Ollama');
  }
  async function handle(act,id){
    switch(act){
      case 'mc-fit':fits=!fits;return render();
      case 'mc-more':limit+=24;return render();
      case 'mc-tags':return tags(id);
      case 'mc-presets':case 'mc-retry':
        if(!hw||act==='mc-retry'){
          dialog('Profili PC','<p id="mcWait">Rilevamento hardware…</p>');await detect();
          if(!$('#modal').open||!$('#mcWait'))return;
        }
        return presetDialog();
      case 'mc-apply':return apply(id);
      case 'mc-undo':return apply();
      case 'mc-add':return manual($('#query').value.trim());
      case 'mc-sync':return sync(id||'');
    }
  }
  return {advisor,results,handle,info,details,badge,size,detect,confirmInstall,
    reset(){fits=false;limit=24},
    get fits(){return fits},get catalog(){return cat},get hardware(){return hw}};
}
