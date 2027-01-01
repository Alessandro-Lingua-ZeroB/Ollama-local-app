// Client con DOM simulato. Tutte le operazioni su Git e SQLite passano dal server reale.
import {developer,applyEdits} from './public/work.js';
import assert from 'node:assert/strict';
import {realpathSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
export async function testStudio(base,root){
  const paths=new Map();
  class Element{
    constructor(){this.value=this.textContent='';this.dataset={};this.style={};this.scrollTop=0;this.selectionStart=this.selectionEnd=0;this.classList={toggle(){}}}
    set innerHTML(html){
      this.html=html;
      this.parts=[...html.matchAll(/data-part="(\d+)"/g)].map(m=>({dataset:{part:m[1]},checked:true}));
      for(const m of html.matchAll(/ id="(dw-[\w-]+)"/g))paths.set('#'+m[1],new Element());
    }
    get innerHTML(){return this.html}
    setSelectionRange(s,e){this.selectionStart=s;this.selectionEnd=e}
    setRangeText(text,start,end){
      this.value=this.value.slice(0,start)+text+this.value.slice(end);
      this.setSelectionRange(start+text.length,start+text.length);
    }
    querySelector(){return new Element()}
    querySelectorAll(selector){return selector==='input[data-part]'?this.parts:[]}
    focus(){document.activeElement=this}
    select(){this.setSelectionRange(0,this.value.length)}
    addEventListener(){}
    setAttribute(){}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const $=n=>paths.get('#dw-'+n);
  for(const n of ['#developer','#dw-review'])paths.set(n,new Element());
  globalThis.document={querySelector:n=>paths.get(n)||null};
  globalThis.window={addEventListener(){}};
  const api=async(url,data,signal)=>{
    const resp=await fetch(base+url,{method:'POST',headers:{'X-LamaDesk':'1','Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(!resp.ok)throw Error((await resp.json()).error);return resp
  };
  let error,exported,copied,externalChange=false;
  const studio=developer({api,desk:async(op,args)=>(await api('/desk',{op,...args})).json(),models:()=>[{installed:true,id:'qwen3.5:4b',name:'Qwen'},{installed:true,id:'fim',mode:'complete',name:'Coder'}],settings:()=>({ctx:4096}),generate:async(m,q,s,each,opts)=>{
    if(opts.mode==='complete'){
      assert.equal(m,'fim');assert.match(q,/demo = <CURSOR>;/);
      return {output:'42'};
    }
    if(opts.system?.includes('solo il frammento fornito')){
      assert.equal(q,'Frammento di main.js:1\ndemo');
      assert.deepEqual(opts.history,[]);
      return {output:'Nome della costante.'};
    }
    assert.match(q,/const demo = 2/);
    if(opts.workspaceReview){
      assert.match(q,/\[1\] \+ const demo = 2/);
      assert.doesNotMatch(q,/quercia|example-test-value|bozza locale|pom.xml|note.md/);
      assert.ok(!opts.history);
      if(externalChange)writeFileSync(join(root,'main.js'),'modifica esterna');
      return {output:JSON.stringify({subject:'Aggiorna demo',findings:[{ref:1,problem:'Valore inatteso',fix:'Controlla il valore',severity:'alta'}]})};
    }
    if(opts.system?.includes('Esamina il diff git')){
      assert.deepEqual(opts.history,[]);
      assert.doesNotMatch(q,/quercia|example-test-value|bozza locale|pom.xml|note.md|Percorsi/);
      return {output:'Solo il diff selezionato'};
    }
    if(opts.workspacePlan){
      assert.doesNotMatch(q,/example-test-value/);
      const source=Number(q.match(/\[(\d+)\] main\.js/)[1]);
      return {output:JSON.stringify({steps:['Modifica demo'],sources:[source,1000],check:'Test del valore'})};
    }
    if(opts.workspaceEdit&&!opts.history){
      assert.match(q,/Aggiorna la costante/);
      return {output:JSON.stringify({edits:[{file:'main.js',before:'demo = 2',after:'demo = 3'},{file:'change.md',before:'',after:'Prima versione'}]})}
    }
    if(!opts.workspaceEdit)return {output:'Piano: aggiornare demo'};
    assert.match(opts.history.at(-1).content,/Piano/);
    return {output:JSON.stringify({edits:[{file:'main.js',before:'demo = 2',after:'demo = 4'}]})}
  },enqueue:(name,fn)=>{const ac=new AbortController();fn(ac.signal);return {ac}},toast:e=>error=e,copy:s=>copied=s,download:body=>exported=JSON.parse(body)});
  const wait=async cond=>{
    for(let i=0;i<500;i++){
      if(error)throw Error(error);
      if(cond())return;
      await new Promise(ok=>setTimeout(ok,20))
    }
    throw Error('Timeout interfaccia: '+$('status')?.textContent)
  };
  studio.show();$('root').value=root;await $('start').onsubmit({preventDefault(){}});
  assert.ok($('folders')?.innerHTML.includes('main.js'),error);
  assert.equal($('policy').value,'Usa sempre demo come costante di riferimento.');
  const workspaceRows=(await (await api('/desk',{op:'list'})).json()).rows;
  const workspaceId=workspaceRows.find(([key])=>key.startsWith('workspace:'))[0];
  const storedPolicy=(await (await api('/desk',{op:'read',id:workspaceId})).json()).item;
  assert.equal(storedPolicy.instructions,'Usa sempre demo come costante di riferimento.');
  assert.equal(storedPolicy.instructionsLoaded,true);
  const event=(w,value='')=>({target:{closest:()=>({dataset:{w,value}})},stopPropagation(){}});
  const click=async(a,v)=>{
    await paths.get('#developer').onclick(event(a,v));
    if(error){const message=error;error=null;throw Error(message)}
  };
  const review=(a,v)=>$('review').onclick(event(a,v));
  const type=text=>{$('editor').value=text;$('editor').oninput()};
  const disk=()=>readFileSync(join(root,'main.js'),'utf8');
  const original=disk(),draft=original+'// bozza locale\n';
  assert.match($('main').innerHTML,/Crea piano/);
  assert.equal(studio.overview()[0].active,true);
  await assert.rejects(studio.visit('missing'),/non disponibile/);
  await click('open','main.js');
  const editorKey=(key,ctrlKey=true)=>$('editor').onkeydown({key,ctrlKey,preventDefault(){}});
  editorKey('h');
  assert.equal($('replacer').hidden,false);
  $('needle').value='DEMO';$('needle').oninput();
  assert.equal($('match').textContent,'1 / 1');
  assert.match($('highlight').innerHTML,/<mark>demo<\/mark>/);
  await click('editor','case');
  assert.equal($('match').textContent,'Nessun risultato');
  await click('editor','case');
  $('sub').value='$&';await click('editor','all');
  assert.equal($('editor').value,original.replace('demo',()=>'$&'));
  assert.equal(studio.overview()[0].drafts,1);
  assert.equal(disk(),original);
  studio.show();editorKey('h');
  assert.equal($('revert').hidden,false);
  await click('editor','undo');
  assert.equal($('editor').value,original);assert.equal(studio.overview()[0].drafts,0);
  editorKey('g');$('needle').value='1:7';
  await click('editor','goto');
  assert.equal($('editor').selectionStart,6);
  await click('editor','expand');
  assert.equal(paths.get('#developer').dataset.expanded,'true');
  editorKey('Escape',false);
  assert.equal(paths.get('#developer').dataset.expanded,'false');
  $('editor').setSelectionRange(6,10);$('editor').onselect();
  assert.equal($('selection').hidden,false);
  await click('explain');
  assert.match($('ai').innerHTML,/Nome della costante/);
  assert.equal($('editor').selectionStart,6);assert.equal($('editor').selectionEnd,10);
  await click('selectionTask','tests');
  assert.match($('goal').value,/Aggiungi test.*main.js:1/);
  await click('resetTask');
  assert.equal(disk(),original);
  await click('open','note.md');
  await click('view','Git');
  await click('gitAll');
  assert.match($('main').innerHTML,/4 file selezionati/);
  await click('gitClear');
  await assert.rejects(click('inspectGit'),/Seleziona/);
  await click('gitSelect','main.js');
  await click('git','main.js');
  assert.match($('main').innerHTML,/const demo = 1/);
  await click('ask');
  assert.match($('ai').innerHTML,/Solo il diff selezionato/);
  externalChange=true;
  await assert.rejects(click('inspectGit'),/cambiato/);
  assert.doesNotMatch($('main').innerHTML,/Prepara correzione/);
  writeFileSync(join(root,'main.js'),original);externalChange=false;
  await click('inspectGit');
  assert.match($('main').innerHTML,/Valore inatteso/);
  assert.doesNotMatch($('main').innerHTML,/dw-progress/);
  assert.match(paths.get('#developer').innerHTML,/1 segnalazione<\/span>/);
  assert.match($('main').innerHTML,/main.js · riga 1/);
  await click('copySubject');
  assert.equal(copied,'Aggiorna demo');
  await click('gotoFinding','0');
  assert.equal($('editor').value,original);assert.equal($('editor').selectionStart,0);
  type(draft);
  await click('view','Git');
  await assert.rejects(click('fixFinding','0'),/bozza/);
  await click('open','main.js');
  assert.equal($('editor').value,draft);type(original);
  await click('view','Git');
  await click('fixFinding','0');
  assert.match($('goal').value,/main.js:1/);assert.match($('goal').value,/Valore inatteso/);
  assert.equal(disk(),original);
  await click('planTask');assert.match($('main').innerHTML,/Modifica demo/);
  writeFileSync(join(root,'main.js'),'modificato dopo il piano');
  await assert.rejects(click('draftTask'),/cambiato/);
  writeFileSync(join(root,'main.js'),original);
  await click('resetTask');
  await click('view','Git');
  await click('inspectGit');
  writeFileSync(join(root,'main.js'),'seconda modifica esterna');
  await assert.rejects(click('fixFinding','0'),/cambiato/);
  assert.doesNotMatch($('main').innerHTML,/Valore inatteso/);
  writeFileSync(join(root,'main.js'),original);
  await click('refresh');
  await click('view','Agente');
  await click('open','main.js');
  type(draft);assert.ok(studio.hasDraft());
  type(original);assert.ok(!studio.hasDraft());
  type(draft);$('editor').setSelectionRange(draft.length,draft.length);await click('toAgent');
  $('goal').value='Porta demo a 3 in main.js';$('goal').oninput();
  await click('planTask');
  assert.match($('main').innerHTML,/Modifica demo/);
  $('steps').value='Aggiorna la costante demo a 3';$('steps').oninput();
  await studio.saved();
  const stored=async()=> (await (await api('/desk',{op:'read',id:workspaceId})).json()).item;
  assert.deepEqual((await stored()).task.steps,['Aggiorna la costante demo a 3']);
  await click('draftTask');await wait(()=>$('review').open);
  assert.match($('review').innerHTML,/demo = 3/);
  assert.match($('review').innerHTML,/Confronta con la tua bozza/);
  assert.match($('review').innerHTML,/bozza locale/);
  assert.equal($('review').parts.length,2);
  $('review').parts[0].checked=false;$('review').onchange();
  await review('adjust','1');
  assert.equal($('patch').value,'Prima versione');
  $('patch').value='password = "example-test-value"';
  await review('update');
  assert.match($('patch-status').textContent,/sensibile/);
  assert.ok(!$('patch').readOnly);
  $('patch').value='Seconda versione <b>';
  await review('update');
  assert.match($('review').innerHTML,/Seconda versione &lt;b&gt;/);
  assert.equal($('review').parts[0].checked,false);
  assert.doesNotMatch(JSON.stringify(await stored()),/Seconda versione|bozza locale/);
  assert.ok(!existsSync(join(root,'change.md')));
  await review('apply');
  assert.equal(disk(),original);
  assert.equal(readFileSync(join(root,'change.md'),'utf8'),'Seconda versione <b>');
  assert.match($('main').innerHTML,/Scritti su disco/);
  assert.match($('main').innerHTML,/Proposta pronta/);
  await click('proposed');
  assert.equal($('review').parts.length,0);
  assert.doesNotMatch($('review').innerHTML,/change.md/);
  await review('adjust','0');
  $('patch').value='Annulla questo ritocco';
  await review('back');
  assert.doesNotMatch($('review').innerHTML,/Annulla questo/);
  await review('cancel');
  await click('open','main.js');
  assert.equal($('editor').value,draft);
  type(draft+'// modificata dopo il confronto');
  await assert.rejects(click('proposed'),/Bozza cambiata/);
  assert.ok(!$('review').open);
  assert.equal(disk(),original);
  type(original);
  await click('noProposal');
  await click('resetTask');
  await click('view','Test');
  $('log').oninput({target:{value:'Errore simulato in main.js:1 · log di sessione 927'}});
  await click('fixTest');
  await wait(()=>$('main').innerHTML.includes('Includi il log della sessione'));
  await click('planTask');
  await click('exit');
  $('root').value=root;await $('start').onsubmit({preventDefault(){}});
  assert.match($('main').innerHTML,/log originale/);
  assert.doesNotMatch($('main').innerHTML,/log di sessione 927/);
  await click('view','Test');
  assert.equal($('log').value,'');
  $('log').oninput({target:{value:'Nuovo log in main.js:1'}});
  await click('view','Agente');
  await click('attachLog');
  assert.match($('main').innerHTML,/Prepara modifiche/);
  await click('resetTask');
  assert.ok(!(await stored()).task);
  await click('open','main.js');
  assert.match($('editor').value,/demo = 2/);
  assert.equal(document.activeElement,$('editor'));
  assert.equal($('editor').selectionStart,0);
  $('editor').setSelectionRange(13,14);
  await click('complete');
  assert.match($('completion').innerHTML,/42/);
  assert.match($('editor').value,/demo = 2/);
  await click('dropSuggestion');assert.equal($('completion').hidden,true);
  const key=(key,ctrlKey=false)=>$('editor').onkeydown({key,ctrlKey,preventDefault(){}});
  key('Enter',true);
  await wait(()=>$('completion').innerHTML?.includes('42'));
  key('Tab');
  assert.match($('editor').value,/demo = 42/);assert.ok(studio.hasDraft());
  assert.match(readFileSync(join(root,'main.js'),'utf8'),/demo = 2/);
  globalThis.confirm=()=>true;
  try{await click('discard')}finally{delete globalThis.confirm}
  assert.match($('editor').value,/demo = 2/);assert.ok(!studio.hasDraft());
  assert.equal(studio.focusFilter(),true);
  assert.equal(document.activeElement,$('filter'));
  $('editor').setSelectionRange(2,5);
  await click('open','note.md');
  assert.match($('main').innerHTML,/main.js/);
  assert.match($('main').innerHTML,/note.md/);
  await click('closeTab','note.md');
  assert.equal($('editor').selectionStart,2);
  assert.equal($('editor').selectionEnd,5);
  $('editor').setSelectionRange(0,0);
  $('mode').onchange({target:{value:'plan'}});$('question').oninput({target:{value:'Porta demo a 4'}});
  await click('ask');assert.match($('ai').innerHTML,/Piano/);
  await click('ask');assert.match($('ai').innerHTML,/Proposta da verificare/);
  await click('proposed');await wait(()=>$('review').open);
  assert.match($('review').innerHTML,/demo = 4/);
  await review('apply');await wait(()=>!studio.hasDraft());
  assert.match($('editor').value,/demo = 4/);
  await click('view','Versioni');assert.match($('main').innerHTML,/main.js/);
  await click('view','IDE');await click('vscode');
  assert.equal(exported.folders[0].path,realpathSync.native(root));
  assert.equal(exported.settings['continue.telemetryEnabled'],false);
  assert.deepEqual(exported.tasks.tasks[0].args,['launch','claude','--model','qwen3.5:4b','--','--permission-mode','plan']);
  await click('exit');assert.ok($('start'));
  await wait(()=>paths.get('#developer').html.includes('id="dw-start"'));
  assert.equal(studio.focusFilter(),false);
  const recents=async()=> (await (await api('/desk',{op:'read',id:'prefs:recentRepos'})).json()).item.repos;
  assert.equal((await recents())[0].root,realpathSync.native(root));
  assert.equal(studio.overview()[0].root,realpathSync.native(root));
  await studio.visit(studio.overview()[0].root,'Test');
  assert.match($('main').innerHTML,/Test locali/);
  await click('exit');
  await click('forget','0');
  await wait(()=>$('status').textContent?.startsWith('Rimossa'));
  assert.equal((await recents()).length,0);
  const opts=new Map([['x.js',{file:'x.js',text:'a a'}]]);
  assert.throws(()=>applyEdits([{file:'x.js',before:'a',after:'z'}],opts),/ambiguo/);
  console.log('Interfaccia simulata · repo, piano, proposta, anteprima, scrittura e cronologia OK')
}
