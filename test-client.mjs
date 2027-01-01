// Verifica della logica JS con elementi minimi in memoria, senza browser né rete.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html=await readFile(new URL('./public/index.html',import.meta.url),'utf8');
const elements=new Map(), listeners={};
function element(selector){
  if(!elements.has(selector))elements.set(selector,{
    style:{setProperty(){}},dataset:{},append(){},contains(){return false},querySelector:element,addEventListener(){},classList:{add(){},remove(){},toggle(){}},value:'',innerHTML:'',hidden:false,
    getContext(){return {}},setAttribute(){},focus(){},close(){this.open=false},showModal(){this.open=true}
  });
  return elements.get(selector);
}
globalThis.document={querySelector:element,querySelectorAll:()=>[],addEventListener:(event,handler)=>listeners[event]=handler};
globalThis.ResizeObserver=class{observe(){}};
globalThis.window={addEventListener:(name,fn)=>listeners[name]=fn,scrollTo(){}};
const interval=globalThis.setInterval;globalThis.setInterval=(...args)=>interval(...args).unref();
globalThis.localStorage={
  getItem(key){return this[key]??null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}
};

import { dashboard } from './server.mjs';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
const nativeFetch=fetch;
document.body=element('body');document.documentElement=element('html');
const model='qwen3.5:4b', file=new File(['documento'],'documento.txt',{type:'text/plain'});
globalThis.FileReader=class{async readAsDataURL(f){this.result='data:;base64,'+Buffer.from(await f.arrayBuffer()).toString('base64');this.onload()}};
window.indexedDB=globalThis.indexedDB={open(){
 const req={result:{objectStoreNames:{contains:()=>true},close(){},transaction(){return {objectStore(){return {getAll(){
 const list={result:[{id:'old',model,title:'Conversazione precedente',messages:[{role:'user',content:'Prova',attachment:{id:'pic',type:'text',file}}]}]};
 queueMicrotask(()=>list.onsuccess());return list}}}}}}};queueMicrotask(()=>req.onsuccess());return req
}};
const server=dashboard(11434,mkdtempSync(join(tmpdir(),'lama-ui-')));
server.listen(0,'127.0.0.1');await once(server,'listening');
const root='http://127.0.0.1:'+server.address().port;
const requests=[];
let status=()=>Response.json({models:[{name:model,size:3e9,caps:['completion','vision']},{name:'ministral-3:3b',size:3e9,caps:['completion']}],version:'test'});
const ready=status;
globalThis.fetch=async(path,opt)=>{
 if(path==='/status')return status();
 if(path==='/desk'){
   const data=JSON.parse(opt.body);
   if(data.op==='stats'&&data.hardware)return Response.json({cpuName:'Prova',adapters:[],total:32*2**30,free:16*2**30,logical:12});
   return nativeFetch(root+path,opt);
 }
 assert.equal(path,'/ask');requests.push(JSON.parse(opt.body));await delay(60);
 return new Response('{"message":{"content":"<script>test</script>"},"done":true}\n',{headers:{'Content-Type':'application/x-ndjson'}});
};
try{
 const app=await import('./public/app.js');await app.ready;
 const click=app.handle;
 async function settle(){for(let i=0;i<200&&app.jobs.length;i++)await delay(10);assert.equal(app.jobs.length,0);await app.writes;assert.ok(!element('#alert').textContent,element('#alert').textContent)}
 const read=async id=>(await app.desk('read',{id})).item;
 assert.equal(element('#boot').hidden,true,element('#boot').textContent);
 for(const k of elements.keys())if(k.startsWith('#'))assert.ok(html.includes('id="'+k.slice(1)+'"'),k);
 assert.equal(element('#overview').hidden,false);
 assert.match(element('#startBody').innerHTML,/Conversazione precedente/);
 assert.match(element('#startBody').innerHTML,/Qwen 3.5 4B/);
 await click('startFilter','draft');
 assert.match(element('#startBody').innerHTML,/Non hai bozze/);
 await click('startFilter','recent');
 element('#startQuery').value='precedente';element('#startQuery').oninput();
 assert.match(element('#startBody').innerHTML,/Conversazione precedente/);
 assert.doesNotMatch(element('#startBody').innerHTML,/Ministral/);
 await click('resetStart');
 await click('resume','old');
 await click('backLibrary');
 assert.equal(element('#overview').hidden,false);
 await click('home');
 assert.match(element('#grid').innerHTML,/Apri chat/);
 assert.match(element('#stats').innerHTML,/286 famiglie/);
 assert.match(element('#advisor').innerHTML,/Profili PC/);
 await click('mc-presets');
 assert.match(element('#modal').innerHTML,/CPU con ampia RAM/);
 await click('mc-apply','eco');
 assert.equal((await read('prefs:main')).ctx,2048);
 assert.equal((await read('prefs:main')).profile,'eco');
 await click('mc-undo');
 assert.equal((await read('prefs:main')).ctx,4096);
 assert.equal((await read('prefs:main')).profile,'balanced');
 await click('close');
 element('#query').value='llama3.2';element('#query').oninput();
 assert.match(element('#grid').innerHTML,/63 tag/);
 await click('mc-tags','llama3.2');
 assert.match(element('#mcRows').innerHTML,/llama3.2:1b/);
 element('#mcTagSearch').value='q6_K';element('#mcTagSearch').oninput();
 assert.match(element('#mcRows').innerHTML,/1b-instruct-q6_K/);
 assert.doesNotMatch(element('#mcRows').innerHTML,/llama3.2:latest/);
 await click('install','llama3.2:1b');
 assert.match(element('#modal').innerHTML,/Rete a consumo attiva/);
 await click('close');await click('clearFilters');
 assert.equal((await read('chat:old')).messages[0].files[0].id,'pic');
 assert.equal(atob((await read('file:pic')).data),'documento');
 await click('activity','vision');
 assert.match(element('#grid').innerHTML,/Qwen 3.5 4B/);
 assert.doesNotMatch(element('#grid').innerHTML,/Ministral/);
 assert.equal(element('#activitySelect').value,'vision');
 element('#activitySelect').onchange({target:{value:'code'}});
 assert.match(element('#activities').innerHTML,/data-id="code" aria-pressed="true"/);
 await click('work');
 await click('api',model);
 assert.equal(element('#api').hidden,false);assert.equal(element('#library').hidden,true);assert.equal(element('#developer').hidden,true);
 assert.match(element('#apiCode').innerHTML,/127\.0\.0\.1:11434\/api\/chat/);assert.match(element('#apiCode').innerHTML,/qwen3\.5:4b/);
 await click('api-task','tools');assert.match(element('#apiNotice').innerHTML,/non dichiara di supportare/);
 await click('api-task','chat');
 await click('start',model);
 await click('backLibrary');
 assert.equal(element('#library').hidden,false);
 assert.equal(element('#activitySelect').value,'code');
 element('#query').value='modello inesistente';element('#query').oninput();
 assert.match(element('#grid').innerHTML,/Azzera filtri/);
 await click('clearFilters');
 assert.equal(element('#query').value,'');
 assert.equal(element('#activitySelect').value,'');
 await click('palette');
 assert.match(element('#actions').innerHTML,/Conversazione precedente/);
 await click('close');
 await click('star',model);await click('start',model);
 const c=app.current;
 await app.attach(c,[file,file]);element('#input').value='Domanda';await click('send');await click('home');await settle();
 assert.match(requests[0].text,/documento\n\ndocumento/);
 assert.equal((await read('chat:'+c.id)).messages[0].files.length,2);
 await click('resume',c.id);
 assert.match(element('#conversation').innerHTML,/&lt;script&gt;/);
 await click('swap','ministral-3:3b');element('#input').value='Altra domanda';await click('send');await settle();
 assert.equal(requests[1].history.length,2);assert.equal(requests[1].model,'ministral-3:3b');
 await click('mark','1');await click('branch','1');await settle();
 assert.equal(app.current.messages.length,2);assert.equal(app.current.parent,c.id);
 assert.ok((await read('chat:'+c.id)).messages[1].mark);
 await click('canvas');element('#code').value='SELECT 1';element('#code').oninput();app.flush();await settle();
 assert.equal((await read('chat:'+app.current.id)).canvas.text,'SELECT 1');
 await click('home');await click('start',model);
 const original=app.current,photo=new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')],'foto.png',{type:'image/png'});
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
 document.createElement=()=>({getContext(){return {drawImage(){}}},toDataURL(){return 'data:image/jpeg;base64,IA=='}});
 await click('swap','ministral-3:3b');
 element('#input').value='Analizza la foto';element('#input').oninput();
 await app.attach(original,[photo]);
 assert.equal(element('#send').disabled,true);
 assert.match(element('#guidance').innerHTML,/Usa Qwen/);
 const n=requests.length;
 await click('send');assert.equal(requests.length,n);
 await click('swap',model);assert.equal(app.current.draft,'Analizza la foto');
 assert.equal(app.current.files.length,1);assert.equal(element('#send').disabled,false);
 await click('detach','d:0');
 await app.attach(original,[photo]);await click('send');await settle();
 assert.match(requests.at(-1).images[0],/^iVBOR/);
 await click('home');await click('resume',original.id);await click('preview','0:0');
 assert.match(element('#modal').innerHTML,/data:image\/png;base64,iVBOR/);
 await click('close');
 await app.desk('save',{id:'doc:doc1',value:{id:'doc1',name:'test.sql',project:'proj',chunks:['sql document test']}});
 await app.desk('save',{id:'project:proj',value:{id:'proj',name:'Progetto prova',system:'Verifica SQL'}});
 const other=await import('./public/app.js?second');await other.ready;
 await other.handle('use','project:proj');element('#input').value='Verifica query sql';await other.handle('send');
 for(let i=0;i<200&&other.jobs.length;i++)await delay(10);
 assert.match(requests.at(-1).system,/test.sql §1/);assert.match(requests.at(-1).system,/Verifica SQL/);
 await click('resume',original.id);
 await app.attach(original,[new File(['Testo '.repeat(13000)+'passaggio richiesto'],'lungo.txt')]);element('#input').value='passaggio richiesto';await click('send');await settle();
 assert.match(requests.at(-1).text,/passaggio richiesto/);assert.match(requests.at(-1).text,/estratti parziali/);
 await click('arena');element('#ma').value=model;element('#mb').value='ministral-3:3b';element('#question').value='Test';
 await click('compare');await settle();assert.match(element('#arenaResults').innerHTML,/Primo token/);
 await click('home');await click('secretStart',model);
 const secret=app.current;await app.attach(secret,[file]);await click('send');await settle();
 assert.equal(await read('chat:'+secret.id),null);
 assert.equal(await read('file:'+secret.messages[0].files[0].id),null);
 for(const a of ['chatMenu','context','agents','projects','search','arena','settings','commands','folder','data','canvas'])await click(a);
 // Primo avvio: stato, Inizio, libreria e nuova chat seguono la stessa diagnosi.
 await click('close');await click('overview');
 const modal=element('#modal'),start=element('#startBody'),pill=element('#status'),tip=element('#toast');
 const offline=setup=>()=>Response.json({error:'offline',setup:{address:'127.0.0.1:11434',...setup}},{status:503});
 status=offline({platform:'win32',installed:false,launcher:''});
 await click('status');
 assert.equal(pill.textContent,'Ollama non trovato');
 assert.ok(modal.open);
 for(const view of [modal,start])assert.match(view.innerHTML,/Installa Ollama su Windows[^]*ollama.com\/download\/windows/);
 assert.match(start.innerHTML,/Conversazione precedente/);assert.doesNotMatch(start.innerHTML,/Modelli locali/);
 status=offline({platform:'linux',installed:true,launcher:'systemd',path:'/usr/local/bin/ollama'});
 await click('setupRetry');
 assert.match(modal.innerHTML,/Avvia Ollama[^]*sudo systemctl start ollama/);assert.doesNotMatch(modal.innerHTML,/menu Start/);
 await click('close');await click('home');
 assert.equal(element('#notice').hidden,false);assert.match(element('#notice').innerHTML,/Ollama è fermo/);
 await click('new');assert.match(modal.innerHTML,/systemctl start/);await click('close');
 status=()=>Response.json({models:[],version:'test',setup:{platform:'linux',installed:true,launcher:'systemd',address:'127.0.0.1:11434'}});
 await click('status');
 for(let i=0;i<50&&!modal.innerHTML.includes('ollama pull');i++)await delay(10);
 assert.equal(pill.textContent,'Nessun modello');
 assert.match(modal.innerHTML,/Scarica il primo modello[^]*Apri impostazioni/);
 const first=modal.innerHTML.match(/ollama pull ([\w.:-]+)/)[1];
 await click('settings');element('#languageUI').value='it';element('#metered').checked=false;await element('#form').onsubmit({preventDefault(){}});
 await click('overview');
 assert.ok(start.innerHTML.includes('data-do="install" data-id="'+first+'"'));
 await click('status');await click('install',first);
 assert.match(modal.innerHTML,/Conferma download/);await click('close');
 await click('status');status=ready;await click('setupRetry');
 assert.ok(!modal.open);assert.equal(tip.textContent,'Ollama è pronto');
 assert.match(start.innerHTML,/Modelli locali/);assert.doesNotMatch(start.innerHTML,/su-card/);
 status=()=>{throw new TypeError('fetch failed')};
 await click('status');
 assert.equal(pill.textContent,'LamaDesk non risponde');assert.match(modal.innerHTML,/Riavvia LamaDesk/);
 await click('install',first);assert.match(modal.innerHTML,/Riavvia LamaDesk/);
 console.log('Client simulato OK · primo avvio, migrazione, allegati, chat in background, cambio modello, rami, segnalibri, privata, menu');
}finally{server.close();server.closeAllConnections()}

