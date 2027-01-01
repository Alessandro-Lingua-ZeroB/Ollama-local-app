// Guida al primo avvio: percorsi e servizi sono simulati, nessun comando viene eseguito.
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {locateOllama} from './setup.mjs';
import {dashboard} from './server.mjs';
import {setupState,setupGuide,setupView} from './public/setup.js';
import {createCatalog,firstModel} from './public/catalog.js';
import {GiB} from './public/sizing.js';

// Rilevamento sul disco per sistema e metodo di installazione.
const unix='/home/dev',windows='C:\\Users\\Dev',local=windows+'\\AppData\\Local';
const find=(platform,files,{PATH='',links={},folders=[],...env}={})=>locateOllama({platform,home:platform==='win32'?windows:unix,
  env:{PATH,...env},file:p=>files.includes(p),folder:p=>folders.includes(p),real:p=>links[p]||p});
const app='/Applications/Ollama.app/Contents/Resources/ollama',unit='/etc/systemd/system/ollama.service',systemd={folders:['/run/systemd/system']};
const copies={
  winApp:find('win32',[local+'\\Programs\\Ollama\\ollama.exe'],{LOCALAPPDATA:local}),
  winFolder:find('win32',['D:\\AI\\ollama.exe','D:\\AI\\ollama app.exe'],{PATH:'C:\\Windows;"D:\\AI"'}),
  winZip:find('win32',['D:\\zip\\ollama.exe'],{PATH:'D:\\zip'}),
  macApp:find('darwin',[app]),
  macLink:find('darwin',['/usr/local/bin/ollama'],{links:{'/usr/local/bin/ollama':'/Volumes/Dati/Ollama.app/Contents/Resources/ollama'}}),
  macBrew:find('darwin',['/opt/homebrew/bin/ollama'],{links:{'/opt/homebrew/bin/ollama':'/opt/homebrew/Cellar/ollama/0.40.26/bin/ollama'}}),
  macCli:find('darwin',['/opt/tools/ollama'],{PATH:'/opt/tools'}),
  linuxService:find('linux',['/usr/local/bin/ollama',unit],systemd),
  linuxContainer:find('linux',['/usr/local/bin/ollama',unit]),
  linuxCli:find('linux',['/home/dev/bin/ollama'],{PATH:'bin::/home/dev/bin',...systemd})
};
assert.deepEqual(Object.fromEntries(Object.entries(copies).map(([k,v])=>[k,v.launcher])),
  {winApp:'app',winFolder:'app',winZip:'cli',macApp:'app',macLink:'app',macBrew:'brew',macCli:'cli',linuxService:'systemd',linuxContainer:'cli',linuxCli:'cli'});
assert.ok(Object.values(copies).every(c=>c.installed&&c.path));
assert.equal(copies.winApp.path,local+'\\Programs\\Ollama\\ollama.exe');
assert.equal(copies.winFolder.path,'D:\\AI\\ollama.exe');
assert.deepEqual(find('linux',[unit],systemd),{platform:'linux',installed:false,path:'',launcher:''});
assert.equal(find('linux',['bin/ollama'],{PATH:'bin'}).installed,false,'percorsi relativi esclusi');
assert.equal(typeof locateOllama().installed,'boolean');

// Stato: un servizio che risponde male non va avviato una seconda volta.
assert.equal(setupState({online:true,installed:true}),'ready');
assert.equal(setupState({online:true,installed:false}),'empty');
assert.equal(setupState({online:false,setup:null}),'server');
assert.equal(setupState({online:false,setup:{installed:false}}),'missing');
assert.equal(setupState({online:false,setup:{installed:true}}),'stopped');
assert.equal(setupState({online:false,setup:{installed:false,responding:true}}),'stuck');

// Ogni caso mostra il passo e il comando del sistema in uso.
const commands=g=>g.options.map(o=>o.command||o.url||'');
const guide=(state,setup,extra={})=>setupGuide({state,setup,...extra});
assert.equal(guide('ready'),null);
const missing=platform=>guide('missing',find(platform,[]));
assert.match(missing('win32').title,/Windows/);assert.deepEqual(commands(missing('win32')),['https://ollama.com/download/windows']);
assert.match(missing('darwin').title,/macOS/);assert.deepEqual(commands(missing('darwin')),['https://ollama.com/download/mac']);
assert.match(missing('linux').title,/Linux/);assert.deepEqual(commands(missing('linux')),['curl -fsSL https://ollama.com/install.sh | sh']);
assert.deepEqual(commands(missing('freebsd')),['https://ollama.com/download']);
const stopped=key=>commands(guide('stopped',copies[key]));
assert.match(guide('stopped',copies.winApp).options[0].text,/menu Start/);
assert.deepEqual(stopped('winApp'),['','ollama serve']);
assert.deepEqual(stopped('winZip'),['ollama serve']);
assert.deepEqual(stopped('macApp'),['open -a Ollama']);
assert.deepEqual(stopped('macBrew'),['brew services start ollama']);
assert.deepEqual(stopped('linuxService'),['sudo systemctl start ollama','journalctl -e -u ollama']);
assert.deepEqual(stopped('linuxCli'),['ollama serve']);
for(const key of Object.keys(copies)){
  const other=copies[key].platform==='win32'?/systemctl|brew|open -a|Applicazioni/:/menu Start|OllamaSetup/;
  for(const state of ['stopped','stuck'])assert.doesNotMatch(JSON.stringify(guide(state,copies[key])),other,key);
}
assert.equal(commands(guide('stuck',copies.linuxService))[0],'sudo systemctl restart ollama');
assert.match(guide('stuck',find('linux',[])).options[0].text,/container/);

// Primo modello: catalogo e stima esistenti, con il blocco della rete a consumo.
const catalog=createCatalog(),cfg={ctx:4096,profile:'balanced'};
const machine=(total,free,extra={})=>({total:total*GiB,free:free*GiB,logical:8,adapters:[],...extra});
const roomy=firstModel(catalog,machine(16,9),cfg);
assert.equal(roomy.mode,'chat');assert.equal(roomy.fit.level,'ram');assert.ok(!roomy.cloud&&!roomy.mlx);
const gpu=firstModel(catalog,machine(32,20,{adapters:[{type:'Dedicata',vram:8*GiB}]}),cfg);
assert.equal(gpu.fit.level,'gpu');
const crowded=firstModel(catalog,machine(16,3),cfg);
assert.equal(crowded.fit.level,'tight');assert.ok(crowded.size>=1);
assert.ok(firstModel(catalog,machine(4,3),cfg).size<2);
assert.equal(firstModel(catalog,machine(2,1),cfg),null);
assert.equal(firstModel(catalog,undefined,cfg),null);
const empty=(extra,setup=copies.macApp)=>guide('empty',setup,{model:roomy,...extra});
assert.deepEqual(empty({metered:false}).buttons[0].slice(0,3),['install','Scarica '+roomy.id,roomy.id]);
assert.equal(empty({metered:true}).buttons[0][0],'settings');
assert.ok(!empty({metered:true}).buttons.some(([act])=>act==='install'));
assert.match(empty({metered:true}).options[0].text,/Rete a consumo/);
for(const metered of [true,false])assert.deepEqual(commands(empty({metered})),['ollama pull '+roomy.id]);
assert.match(empty({},copies.linuxService).note,/systemctl start/);assert.equal(empty({}).note,'');
for(const [hardware,text] of [['waiting',/Rilevamento/],['failed',/non è stato rilevato/],['ready',/variante più piccola/]]){
  const g=empty({model:null,hardware});
  assert.match(g.text,text);assert.equal(g.buttons[0][0],'home');
}

// Resa: passi annunciati, testo esterno protetto e indirizzi copiabili nella finestra Windows.
const view=(g,extra={})=>setupView(g,{icon:()=>'',summary:m=>'<b>'+m.id+'</b>',...extra});
assert.match(view(guide('stopped',{...copies.linuxCli,path:'/tmp/<b>'})),/Trovato in \/tmp\/&lt;b&gt;/);
assert.match(view(guide('stopped',copies.macApp)),/data-step="done".*data-step="current" aria-current="step".*data-step="todo"/);
assert.match(view(missing('win32')),/<a href="https:\/\/ollama.com\/download\/windows" target="_blank" rel="noopener noreferrer">/);
assert.doesNotMatch(view(missing('win32'),{links:false}),/<a /);
assert.match(view(missing('win32'),{links:false}),/data-do="copyText" data-id="https:\/\/ollama.com\/download\/windows"/);
assert.match(view(empty({})),new RegExp('<b>'+roomy.id+'</b>'));
assert.doesNotMatch(view(guide('server')),/su-steps/);

// Server reale: diagnosi solo quando serve e nessuna per gli errori di LamaDesk.
const listen=async s=>{s.listen(0,'127.0.0.1');await once(s,'listening');return s.address().port};
let models=[],broken='';
const ollama=http.createServer((req,res)=>{
  if(broken==='page')return res.end('<h1>Altro servizio</h1>');
  if(broken==='error'){res.statusCode=500;return res.end('{"error":"guasto"}')}
  res.end(JSON.stringify(req.url==='/api/version'?{version:'test'}:{models:req.url==='/api/tags'?models:[]}));
});
const port=await listen(ollama),closed=http.createServer(),free=await listen(closed);
closed.close();await once(closed,'close');
let copy=copies.linuxService,checks=0;
const locate=()=>{checks++;return copy};
const open=async api=>{const web=dashboard(api,mkdtempSync(join(tmpdir(),'lama-setup-')),locate);return {web,base:'http://127.0.0.1:'+await listen(web)}};
const up=await open(port),down=await open(free);
const status=async({base})=>{const r=await fetch(base+'/status');return {code:r.status,...await r.json()}};
try{
  let s=await status(down);
  assert.equal(s.code,503);assert.match(s.error,/non raggiungibile/);
  assert.deepEqual(s.setup,{...copies.linuxService,address:'127.0.0.1:'+free,responding:false});
  copy=find('linux',[]);
  assert.equal(setupState({online:false,setup:(await status(down)).setup}),'missing');
  s=await status(up);
  assert.equal(s.code,200);assert.deepEqual(s.models,[]);assert.equal(s.setup.address,'127.0.0.1:'+port);
  models=[{name:'remote:latest',remote_host:'fake',capabilities:['completion'],size:1}];
  assert.ok((await status(up)).setup,'i modelli solo cloud non contano');
  models=[{name:'qwen3:8b',capabilities:['completion'],size:5e9}];checks=0;
  assert.equal((await status(up)).setup,undefined);assert.equal(checks,0);
  for(broken of ['page','error']){
    s=await status(up);
    assert.ok(s.code>=500);assert.equal(setupState({online:false,setup:s.setup}),'stuck',broken);
  }
  assert.ok((await fetch(up.base+'/setup.js')).ok);
  const other=await fetch(down.base+'/ask',{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1'},body:JSON.stringify({model:'qwen3:8b',text:'ciao'})});
  assert.equal((await other.json()).setup,undefined);
}finally{up.web.close();down.web.close();ollama.close()}
console.log('Primo avvio · installazione, servizio e primo modello su Windows, macOS e Linux OK');
