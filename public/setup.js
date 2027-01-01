// First-run guide. The server reports what it found on this PC, the catalog proposes
// the model. Commands checked against docs.ollama.com on 2027-01-01.
import {esc} from './render.js';

const systems={win32:'Windows',darwin:'macOS',linux:'Linux'};
const downloads={
  win32:{text:'Scarica OllamaSetup.exe ed eseguilo. Serve Windows 10 22H2 o successivo. Non servono permessi di amministratore. Al termine Ollama resta attivo in background.',url:'https://ollama.com/download/windows'},
  darwin:{text:'Scarica Ollama.dmg, trascina Ollama in Applicazioni e aprilo. Serve macOS 14 Sonoma o successivo.',url:'https://ollama.com/download/mac'},
  linux:{text:'Esegui lo script ufficiale in un terminale. Può chiedere la password di amministratore. Se il sistema usa systemd, avvia anche il servizio.',command:'curl -fsSL https://ollama.com/install.sh | sh'}
};
const serve={text:'Avvialo in un terminale e lascia aperta la finestra.',command:'ollama serve'};
const starts={
  app:{win32:[{text:'Apri Ollama dal menu Start. L’icona compare nell’area di notifica.'},{text:'In alternativa usa un terminale e lascialo aperto.',command:'ollama serve'}],
    darwin:[{text:'Apri Ollama dalla cartella Applicazioni oppure da un terminale.',command:'open -a Ollama'}]},
  brew:[{text:'Avvia il servizio di Homebrew. Ripartirà anche al prossimo accesso.',command:'brew services start ollama'}],
  systemd:[{text:'Avvia il servizio di sistema.',command:'sudo systemctl start ollama'},{text:'Se non parte, controlla gli ultimi messaggi del servizio.',command:'journalctl -e -u ollama'}],
  cli:[serve]
};
const restarts={
  app:{win32:[{text:'Chiudi Ollama dall’icona nell’area di notifica, poi riaprilo dal menu Start.'}],
    darwin:[{text:'Esci da Ollama dall’icona nella barra dei menu, poi riaprilo.',command:'open -a Ollama'}]},
  brew:[{text:'Riavvia il servizio di Homebrew.',command:'brew services restart ollama'}],
  systemd:[{text:'Riavvia il servizio di sistema.',command:'sudo systemctl restart ollama'},{text:'Se il problema resta, controlla gli ultimi messaggi del servizio.',command:'journalctl -e -u ollama'}],
  cli:[{text:'Interrompi con Ctrl+C il terminale in cui è attivo, poi riavvialo.',command:'ollama serve'}]
};
const pick=(table,{launcher,platform})=>{
  const row=table[launcher]||table.cli;
  return Array.isArray(row)?row:row[platform]||table.cli;
};

export function setupState({online,installed,setup}){
  if(online)return installed?'ready':'empty';
  if(!setup)return 'server';
  // Something answers on the port: another "start" would fail, even without a known install.
  return setup.responding?'stuck':setup.installed?'stopped':'missing';
}

// Plain data, so that every case can be checked without a page.
export function setupGuide({state,setup,model,metered,hardware='ready'}){
  const at=setup?.address||'127.0.0.1:11434',platform=setup?.platform;
  const retry=['setupRetry','Riprova'];
  switch(state){
    case 'server':return {state,status:'LamaDesk non risponde',title:'Riavvia LamaDesk',step:0,
      text:'Il server locale di LamaDesk non risponde, quindi non è possibile controllare Ollama. Chiudi e riapri LamaDesk, poi ricarica la pagina.',options:[],buttons:[retry]};
    case 'missing':return {state,status:'Ollama non trovato',title:'Installa Ollama'+(systems[platform]?' su '+systems[platform]:''),step:1,
      text:'Ollama esegue i modelli sul tuo PC. LamaDesk non lo ha trovato nelle cartelle abituali né nel PATH.',
      options:[downloads[platform]||{text:'Scegli la versione per il tuo sistema.',url:'https://ollama.com/download'}],
      note:'Se lo hai già in un’altra cartella o in un container, avvialo su '+at+' e premi Riprova.',buttons:[retry]};
    case 'stopped':return {state,status:'Ollama è fermo',title:'Avvia Ollama',step:2,
      text:'Ollama è installato, ma non risponde su '+at+'.',detail:setup.path,options:pick(starts,setup),
      note:'Se hai cambiato indirizzo o porta con OLLAMA_HOST, ripristina '+at+'.',buttons:[retry]};
    case 'stuck':return {state,status:'Ollama non risponde',title:setup.installed?'Riavvia Ollama':'Controlla la porta di Ollama',step:2,
      text:'Qualcosa è attivo su '+at+', ma non dà la risposta attesa da Ollama.',detail:setup.path,
      options:setup.installed?pick(restarts,setup):[{text:'Se usi un container, riavvialo. Se la porta è occupata da un altro programma, chiudilo e avvia Ollama.'}],
      note:'Se il PC è molto occupato, attendi qualche secondo e premi Riprova prima di riavviare.',buttons:[retry]};
    case 'empty':{
      const catalog=['home',model?'Altri modelli':'Apri il catalogo'];
      const note=setup?.launcher==='systemd'?'Avevi già dei modelli? Il servizio di sistema e Ollama avviato dal tuo utente usano cartelle diverse. Chiudi LamaDesk, esegui «sudo systemctl start ollama» e riaprilo.':'';
      const base={state,status:'Nessun modello locale installato',title:'Scarica il primo modello',step:3,note,options:[],buttons:[catalog,retry]};
      if(!model)return {...base,text:hardware==='waiting'?'Ollama è attivo. Rilevamento hardware per scegliere un modello adatto…':
        hardware==='failed'?'Ollama è attivo. L’hardware non è stato rilevato: scegli dal catalogo un modello di peso inferiore alla RAM libera.':
        'Ollama è attivo, ma nessun modello di chat consigliato rientra nella memoria di questo PC. Cerca nel catalogo una variante più piccola.'};
      const command='ollama pull '+model.id;
      return {...base,model,text:'Ollama è attivo. Per iniziare ti proponiamo un modello di chat scelto in base a RAM, GPU e processore di questo PC.',
        options:metered?[{text:'«Rete a consumo» è attiva e blocca i download da LamaDesk. Disattivala nelle impostazioni, oppure scarica il modello da un terminale.',command}]:
          [{text:'In alternativa scaricalo da un terminale.',command}],
        buttons:[metered?['settings','Apri impostazioni','',true]:['install','Scarica '+model.id,model.id,true],catalog,retry]};
    }
    default:return null;
  }
}

// links is false in the Windows desktop window, which blocks external pages.
export function setupView(guide,{icon,summary,links=true}){
  const button=([act,label,id='',main])=>'<button type="button" class="'+(main?'primary':'soft')+'" data-do="'+act+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
  const copy=(value,label)=>'<button type="button" class="icon" data-do="copyText" data-id="'+esc(value)+'" title="'+label+'" aria-label="'+label+'">'+icon('copy')+'</button>';
  const option=({text,command,url})=>'<div class="su-option"><p>'+esc(text)+'</p>'+
    (command?'<div class="su-code"><code>'+esc(command)+'</code>'+copy(command,'Copia comando')+'</div>':'')+
    (url?'<div class="su-code">'+(links?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(url)+'</a>':'<code>'+esc(url)+'</code>')+copy(url,'Copia indirizzo')+'</div>':'')+'</div>';
  const steps=guide.step?'<ol class="su-steps">'+['Installa Ollama','Avvialo','Scarica un modello'].map((name,i)=>{
    const done=i+1<guide.step,current=i+1===guide.step;
    return '<li data-step="'+(done?'done':current?'current':'todo')+'"'+(current?' aria-current="step"':'')+'><i>'+(done?icon('ok'):i+1)+'</i>'+name+(done?'<span class="su-hidden"> completato</span>':'')+'</li>';
  }).join('')+'</ol>':'';
  return steps+'<p>'+esc(guide.text)+'</p>'+(guide.detail?'<small class="su-path">Trovato in '+esc(guide.detail)+'</small>':'')+
    (guide.model&&summary?summary(guide.model):'')+guide.options.map(option).join('')+
    (guide.note?'<small>'+esc(guide.note)+'</small>':'')+'<div class="buttons">'+guide.buttons.map(button).join('')+'</div>';
}
