import {esc,lineChanges} from './render.js';
import {reviewLimit} from './git-review.js';

const action=(a,text,value='',cls='')=>'<button class="dw-btn '+cls+'" type="button" data-w="'+a+'" data-value="'+esc(value)+'">'+esc(text)+'</button>';
const row=(ico,label,tail='')=>'<div class="da-heading">'+ico+'<strong>'+esc(label)+'</strong><span class="spacer"></span>'+tail+'</div>';
const badge=(text,ok=false)=>'<span class="da-badge'+(ok?' da-ok':'')+'">'+esc(text)+'</span>';
const fileName=f=>f.split('/').pop();
const sourceButton=(source,i)=>'<button type="button" class="da-link" data-w="source" data-value="'+i+'" title="'+esc(source.file)+'">'+esc(source.file)+'<small>r. '+source.line+'</small></button>';

export function agentView({repo,icon,goal,task,proposal,model,log,useLog,active,progress,missingLog}){
  const done=task?.applied?.length>0;
  const differentBranch=task?.branch&&task.branch!==repo.branch;
  let html='<div class="da-work">';
  html+='<div class="da-heading"><div class="da-avatar">'+icon('spark')+'</div><h2>Agente locale</h2><span class="spacer"></span>'+
    (task&&!proposal.length?action('resetTask','Nuova attività'):badge(model?'Ollama locale':'Modello assente',!!model))+'</div>';
  if(!task){
    html+='<p class="da-note">Descrivi la modifica. L’agente cerca i sorgenti e prepara un piano da rivedere con te.</p>'+
      '<div class="da-compose"><textarea id="dw-goal" rows="4" maxlength="3000" aria-label="Obiettivo della modifica" placeholder="Es. Correggi il calcolo del totale quando lo sconto è nullo e aggiungi un test di regressione.">'+esc(goal)+'</textarea>'+
      (log?'<label class="da-use"><input type="checkbox" id="dw-includeLog" '+(useLog?'checked':'')+'> Includi il log della sessione</label>':'')+
      '<div class="da-heading"><small>Ctrl + Invio</small><span class="spacer"></span>'+
      '<button class="dw-btn dw-hot" type="button" data-w="planTask">Crea piano '+icon('arrow')+'</button></div></div>'+
      '<div class="da-templates">'+action('template','Risolvi un bug','bug')+action('template','Refactoring','refactor')+action('template','Aggiungi test','tests')+'</div>';
    if(active)html+='<p class="da-note">File attivo · '+esc(active)+'</p>';
    html+='<section class="da-git">'+row(icon('code'),'Modifiche Git',action('view','Vedi tutte · '+repo.changes.length,'Git'))+
      (repo.changes.slice(0,5).map(x=>'<button type="button" class="da-git-file" data-w="git" data-value="'+esc(x.file)+'"><span class="da-state">'+esc(x.state)+'</span><span>'+esc(x.file)+'</span>'+icon('right')+'</button>').join('')||'<p class="da-note">Nessuna modifica nei file inclusi.</p>')+'</section>';
    html+='<p class="da-lock">'+icon('shield')+'Scrittura e test richiedono la tua conferma.</p>';
  }else{
    const stage=proposal.length?1:done?2:0;
    html+='<div class="da-route">'+['Piano','Confronto','Verifica'].map((name,i)=>'<span class="'+(i===stage?'da-current':i<stage?'da-done':'')+'"><b>'+(i<stage?'✓':i+1)+'</b>'+name+'</span>').join('')+'</div>'+
      '<p class="da-goal">'+esc(task.goal)+'</p>';
    if(differentBranch)html+='<p class="da-warning da-branch" role="status">Il piano appartiene al ramo <strong>'+esc(task.branch)+'</strong>. Ora sei su <strong>'+esc(repo.branch)+'</strong>. '+
      (proposal.length?'Torna sul ramo di origine e aggiorna la repo per riprendere la proposta.':done?'I risultati si riferiscono al ramo di origine.':'Riformula il piano per lavorare su questo ramo.')+'</p>';
    if(!proposal.length&&!done){
      html+=row(icon('list'),'Piano di lavoro',differentBranch?'':action('revise','Riformula'))+
        '<textarea aria-label="Piano di lavoro modificabile" id="dw-steps" rows="'+Math.min(10,task.steps.length*2+1)+'" maxlength="2300">'+esc(task.steps.join('\n'))+'</textarea>'+
        '<p class="da-note">Modifica i passaggi e scegli i file. Usa + nell’albero per aggiungere altre fonti.</p>'+
        '<p class="da-limit" id="dw-limit" role="status"></p>'+
        '<div class="da-sources">'+task.sources.map((s,i)=>'<div class="da-item"><input type="checkbox" data-source="'+i+'" aria-label="Includi '+esc(s.file)+'" '+(s.selected?'checked':'')+'>'+sourceButton(s,i)+'</div>').join('')+'</div>';
    }else{
      html+='<ol class="da-steps">'+task.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol>';
    }
    if(task.check)html+='<p class="da-check"><strong>Come verificare</strong>'+esc(task.check)+'</p>';
    if(done)html+='<section class="da-result">'+row(icon('ok'),'Scritti su disco',action('view','Versioni','Versioni'))+
      task.applied.map(f=>action('open',f,f,'da-file')).join('')+'</section>';
    if(proposal.length){
      html+='<section class="da-result">'+row(icon('code'),'Proposta pronta',badge('In memoria'))+proposal.map(f=>'<div class="da-proposed">'+esc(f.file)+'</div>').join('')+'</section>'+
        '<div class="da-actions">'+action('noProposal','Scarta proposta')+action('proposed','Confronta file','','dw-hot')+'</div>';
    }else if(done){
      if(task.test)html+='<p class="da-note">'+esc(task.test)+'</p>';
      html+='<div class="da-actions">'+action('view','Controlla Git','Git')+action('view','Vai ai test','Test','dw-hot')+'</div>';
    }else if(differentBranch){
      html+='<div class="da-actions">'+action('revise','Riformula sul ramo corrente','','dw-hot')+'</div>';
    }else if(missingLog){
      html+='<p class="da-note">Il log originale è rimasto nella sessione precedente. Aggiungi un nuovo log dai test oppure riformula il piano.</p>'+
        '<div class="da-actions">'+(log.trim()?action('attachLog','Usa il log della sessione','','dw-hot'):action('view','Vai ai test','Test','dw-hot'))+'</div>';
    }else{
      html+='<div class="da-actions">'+action('draftTask','Prepara modifiche','','dw-hot')+'</div>';
    }
  }
  return html+'<div role="status" id="dw-progress" '+(progress?'':'hidden')+'>'+esc(progress)+'</div></div>';
}

export function contextView({icon,repo,active,pins,task,model,ctx,completion,options,instructions}){
  const names=[...new Set([active,...pins].filter(Boolean))];
  const chosen=task?task.sources.filter(x=>x.selected).map(x=>x.file):names;
  const counts=new Map();
  for(const name of repo.files){
    const type=name.split('.').at(-1).toLowerCase();
    if(type.length<=10)counts.set(type,1+(counts.get(type)||0));
  }
  return '<div class="da-context">'+row(icon('cpu'),'Modello locale')+
    '<select aria-label="Modello per l’agente" id="dw-model">'+options+'</select>'+
    '<small>'+(model?(ctx.toLocaleString('it-IT')+' token di contesto'):'Avvia Ollama e aggiorna la libreria.')+'</small>'+
    (completion?'<div class="da-complete">'+icon('ok')+'Completa in editor · Ctrl + Invio</div>':'')+
    '<section>'+row(icon('folder'),task?'Fonti scelte':'Contesto',badge(String(chosen.length)))+
    (chosen.length?chosen.map(f=>'<div class="da-pin" title="'+esc(f)+'">'+icon('code')+'<span>'+esc(fileName(f))+'</span>'+
      (!task&&f!==active?action('pin','×',f):'')+'</div>').join(''):'<p class="da-note">La ricerca è automatica. Puoi indicare file specifici con +.</p>')+
    action('filter','Cerca file · Ctrl P')+'</section>'+
    '<section>'+row(icon('sliders'),'Istruzioni della repo')+
    '<textarea id="dw-policy" aria-label="Istruzioni per questa repository" rows="4" maxlength="1800" placeholder="Es. Java 8, Oracle, SmartClient. Mantieni le API esistenti.">'+esc(instructions)+'</textarea>'+
    action('policy','Salva istruzioni')+'</section>'+
    '<section>'+row(icon('box'),'Progetto')+'<div class="da-types">'+
    [...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,n])=>badge(k+' · '+n)).join('')+'</div>'+
    '<p class="da-note">'+repo.files.length+(repo.files.length===1?' file incluso':' file inclusi')+' · '+repo.tests.length+(repo.tests.length===1?' comando di test':' comandi di test')+'</p></section>'+
    '</div>';
}

export function gitView({repo,icon,selection,dirty,diff,report,progress}){
  const {changes,head}=repo;
  const labels={A:'Nuovo',M:'Modificato',D:'Eliminato'};
  let html='<div class="da-work dg-work"><div class="da-heading"><div class="da-avatar">'+icon('branch')+'</div><h2>Revisione Git</h2><span class="spacer"></span>'+
    badge(head?'HEAD · '+head.slice(0,8):'Primo commit')+'</div>';
  if(!changes.length)return html+'<p class="da-note">Nessuna modifica su disco nei file inclusi. Usa Aggiorna dopo aver modificato il progetto.</p></div>';
  html+='<p class="da-note">Confronta i file sul disco con '+(head?'l’ultimo commit':'una base vuota')+'. Sono inclusi i file nuovi e le modifiche in staging. Le bozze restano fuori.</p>'+
    '<section class="dg-files">'+row(icon('code'),'Modifiche · '+changes.length,
      (selection.size?action('gitClear','Azzera'):'')+action('gitAll',changes.length>reviewLimit?'Primi '+reviewLimit:'Tutti'))+
    '<div id="dw-git-files">'+changes.map(({file,state},i)=>{
      const selected=selection.has(file),open=diff?.file===file;
      return '<div class="dg-row'+(open?' dg-open':'')+'">'+
        '<label title="'+esc(file)+'"><input type="checkbox" data-git="'+i+'" '+(selected?'checked':selection.size>=reviewLimit?'disabled':'')+'>'+
        '<span class="da-state dg-'+state+'" title="'+labels[state]+'">'+state+'</span><span>'+esc(file)+'</span></label>'+
        (dirty.has(file)?badge('Bozza'):'')+'<button type="button" class="dw-btn" data-w="git" data-value="'+esc(file)+'" aria-label="Confronta '+esc(file)+'" aria-expanded="'+open+'">'+(open?'Chiudi':'Diff')+icon('right')+'</button></div>';
    }).join('')+'</div>'+
    '<div class="da-heading dg-review"><small aria-live="polite">'+(selection.size===1?'1 file selezionato':selection.size+' file selezionati')+' · max '+reviewLimit+'</small><span class="spacer"></span>'+
    '<button type="button" class="dw-btn dw-hot" data-w="inspectGit" '+(!selection.size?'disabled':'')+'>'+icon('spark')+(report?'Ripeti revisione':'Rivedi con Ollama')+'</button></div></section>'+
    (progress?'<div id="dw-progress" role="status">'+esc(progress)+'</div>':'<p class="da-lock">'+icon('shield')+'Solo i diff selezionati. Nessun commit automatico.</p>');
  if(diff){
    html+='<section class="dg-diff">'+row(icon('code'),diff.file,diff.hash===null?badge('Eliminato'):action('open','Apri file',diff.file))+
      reviewDiff(diff.before,diff.after)+'</section>';
  }
  if(report){
    const {findings,skipped,partial,model,subject}=report;
    html+='<section class="dg-report" id="dw-findings">'+row(icon('search'),'Segnalazioni · '+findings.length,badge(model))+
      (partial?'<p class="dg-warning">Revisione parziale. Alcune righe non entrano nel contesto. Seleziona meno file o aumenta il contesto del modello.</p>':'')+
      (skipped?'<p class="dg-warning">Segnalazioni scartate per dati o riferimenti non validi · '+skipped+'</p>':'')+
      (!findings.length?'<p class="da-note">'+(skipped?'Nessuna segnalazione verificabile.':'Il modello non ha rilevato problemi nelle righe esaminate.')+' Esegui i test per verificare il comportamento.</p>':'')+
      findings.map((f,i)=>'<article class="dg-finding dg-'+f.severity+'">'+
        '<div class="da-heading"><span class="da-badge">Priorità '+f.severity+'</span><strong>'+esc(f.file)+(f.deleted?' · eliminato':' · riga '+f.line)+'</strong></div>'+
        '<p>'+esc(f.problem)+'</p><pre>'+f.mark+' '+esc(f.snippet)+'</pre><p class="da-note">'+esc(f.fix)+'</p>'+
        '<div class="da-actions">'+(f.deleted?action('git','Vedi rimozione',f.file):
          action('gotoFinding','Vai alla riga',i)+action('fixFinding','Prepara correzione',i,'dw-hot'))+'</div></article>').join('')+
      (subject?'<div class="dg-title">'+row(icon('branch'),'Titolo di commit suggerito',action('copySubject','Copia titolo'))+'<p>'+esc(subject)+'</p></div>':'')+'</section>';
  }
  return html+'</div>';
}

export function reviewDiff(before,after){
  const {a,first,tail,old,next,rows}=lineChanges(before,after);
  const finalBreak=before&&after&&before.endsWith('\n')!==after.endsWith('\n')?
    (after.endsWith('\n')?' · Aggiunto a capo finale':' · Rimosso a capo finale'):'';
  const folded=(data,start)=>'<details><summary>Righe '+start+'–'+(start+data.length-1)+' invariate</summary><pre>'+esc(data.join('\n'))+'</pre></details>';
  let left=1,right=1,added=0,removed=0;
  function row(mark,text){
    const tag=mark==='+'?'ins':mark==='−'?'del':'div';
    if(mark==='+')added++;
    if(mark==='−')removed++;
    return '<'+tag+' class="da-line"><i>'+(mark==='+'?'':left++)+'</i><i>'+(mark==='−'?'':right++)+'</i><b>'+mark+'</b><span>'+esc(text)+'</span></'+tag+'>';
  }
  function context(data,head,end){
    const skip=data.length-head-end;
    if(skip<=2)return data.map(text=>row(' ',text)).join('');
    const top=data.slice(0,head).map(text=>row(' ',text)).join('');
    const middle=folded(data.slice(head,head+skip),left);
    left+=skip;right+=skip;
    return top+middle+data.slice(head+skip).map(text=>row(' ',text)).join('');
  }
  let html=context(a.slice(0,first),0,3);
  if(rows){
    for(let i=0;i<rows.length;){
      if(rows[i][0]!==' '){html+=row(...rows[i++]);continue}
      const start=i;
      while(i<rows.length&&rows[i][0]===' ')i++;
      html+=context(rows.slice(start,i).map(x=>x[1]),3,3);
    }
  }else{
    html+='<strong>Prima · riga '+left+'</strong><pre>'+esc(old.join('\n'))+'</pre>'+
      '<strong>Dopo · riga '+right+'</strong><pre>'+esc(next.join('\n'))+'</pre>';
    left+=old.length;right+=next.length;
  }
  html+=context(a.slice(a.length-tail),3,0);
  const counts=rows?'<span>+'+added+'</span> <span>−'+removed+'</span>':'Confronto per blocchi';
  return '<div class="da-stats">'+counts+finalBreak+'</div><div class="da-diff">'+html+'</div>';
}

export function proposalEditor(file,icon){
  return '<div class="da-review-head">'+row(icon('code'),'Modifica proposta')+
    '<p class="da-note">Ritocca il codice e aggiorna il confronto. Il file sul disco e la tua bozza restano invariati.</p></div>'+
    '<label class="da-edit-label" for="dw-patch">'+esc(file)+'</label>'+
    '<textarea id="dw-patch" wrap="off" spellcheck="false"></textarea>'+
    '<div id="dw-patch-status" role="alert"></div>'+
    '<div class="dw-row dw-approve">'+action('back','Annulla')+action('update','Aggiorna confronto','','dw-hot')+'</div>';
}

export function reviewView(p,icon){
  const partial=!p.undo&&p.files.length>1;
  return '<div class="da-review-head">'+row(icon('code'),p.undo?'Ripristina versione':'Rivedi le modifiche',action('cancel','Chiudi'))+
    '<p class="da-note">'+(partial?'Seleziona i file da scrivere. Gli altri restano in attesa.':'Controlla il confronto prima di confermare la scrittura.')+'</p></div>'+
    p.files.map((f,i)=>'<section class="da-change"><div class="da-change-head"><label>'+
      (partial?'<input type="checkbox" data-part="'+i+'" checked>':'')+
      '<strong>'+esc(f.file)+'</strong>'+badge(f.before===null?'Nuovo':f.after===null?'Rimozione':'Modificato')+'</label>'+
      (p.source==='agent'?action('adjust','Modifica proposta',i):'')+'</div>'+
      (f.draft!==undefined?'<details class="da-draft"><summary>Confronta con la tua bozza</summary>'+reviewDiff(f.draft,f.after)+'</details>'+
        '<p class="da-warning">Rispetto al disco · la scrittura include anche la tua bozza.</p>':'')+
      reviewDiff(f.before,f.after)+'</section>').join('')+
    '<div class="dw-row dw-approve">'+action('cancel','Annulla')+action('apply',p.undo?'Conferma ripristino':'Scrivi '+p.files.length+' file','','dw-hot')+'</div>';
}
