// Client con DOM simulato. Tutte le operazioni su Git e SQLite passano dal server reale.
import {developer,applyEdits} from './public/work.js';
import assert from 'node:assert/strict';
import {realpathSync} from 'node:fs';
export async function testStudio(base,root){
  const paths=new Map();
  class Element{
    constructor(){this.value='';this.dataset={};this.scrollTop=0;this.selectionStart=this.selectionEnd=0}
    set innerHTML(html){
      this.html=html;
      for(const m of html.matchAll(/ id="(dw-[\w-]+)"/g))paths.set('#'+m[1],new Element());
    }
    get innerHTML(){return this.html}
    setSelectionRange(s,e){this.selectionStart=s;this.selectionEnd=e}
    querySelector(){return new Element()}
    querySelectorAll(){return []}
    focus(){document.activeElement=this}
    select(){this.setSelectionRange(0,this.value.length)}
    addEventListener(){}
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
  let error,exported;
  const studio=developer({api,desk:async(op,args)=>(await api('/desk',{op,...args})).json(),models:()=>[{installed:true,id:'qwen3.5:4b',name:'Qwen'}],settings:()=>({ctx:4096}),generate:async(m,q,s,each,opts)=>{
    assert.match(q,/const demo = 2/);
    if(!opts.workspaceEdit)return {output:'Piano: aggiornare demo'};
    assert.match(opts.history.at(-1).content,/Piano/);
    return {output:JSON.stringify({edits:[{file:'main.js',before:'demo = 2',after:'demo = 4'}]})}
  },enqueue:(name,fn)=>{const ac=new AbortController();fn(ac.signal);return {ac}},toast:e=>error=e,download:body=>exported=JSON.parse(body)});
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
  const event=(w,value='')=>({target:{closest:()=>({dataset:{w,value}})},stopPropagation(){}});
  const click=async(a,v)=>{paths.get('#developer').onclick(event(a,v));await wait(()=>!studio.hasDraft()||paths.get('#developer').html.includes('Risposta pronta')||$('review').open)};
  await click('open','main.js');
  assert.match($('editor').value,/demo = 2/);
  assert.equal(document.activeElement,$('editor'));
  assert.equal($('editor').selectionStart,0);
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
  paths.get('#developer').onclick(event('proposed'));await wait(()=>$('review').open);
  assert.match($('review').innerHTML,/demo = 4/);
  $('review').onclick(event('apply'));await wait(()=>!studio.hasDraft());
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
  await click('forget','0');
  await wait(()=>$('status').textContent?.startsWith('Rimossa'));
  assert.equal((await recents()).length,0);
  const opts=new Map([['x.js',{file:'x.js',text:'a a'}]]);
  assert.throws(()=>applyEdits([{file:'x.js',before:'a',after:'z'}],opts),/ambiguo/);
  console.log('Interfaccia simulata · repo, piano, proposta, anteprima, scrittura e cronologia OK')
}
