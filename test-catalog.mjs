import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import http from 'node:http';
import {dashboard} from './server.mjs';
import {parseRegistry} from './registry.mjs';
import {snapshot} from './public/registry.js';
import {localName,canonical} from './public/model-id.js';
import {createCatalog,browse,recommendations} from './public/catalog.js';
import {limits,assess,presets,GiB,graphicsMemory} from './public/sizing.js';
import {mergeGraphics,policy} from './performance.mjs';

const c=createCatalog(),cfg={ctx:4096,profile:'balanced'};
assert.ok(c.families.size>=286);
assert.equal(c.index.size,snapshot.reduce((s,f)=>s+f.tags.length,0));
assert.ok(c.index.size>=7797);
for(const [id,m] of c.index){
  assert.ok(m.cloud||localName(id),id);
  assert.ok(m.cloud||m.size>0,id);
  assert.ok(!m.min||m.min<=m.size,id);
}
const machine=(ram,free,vram=0)=>({total:ram*GiB,free:free*GiB,logical:12,
  adapters:[{name:'Intel UHD',type:'Integrata',vram:16*GiB},{name:'GPU',type:'Dedicata',vram:vram*GiB}]});
const cpu=machine(32,14),gpu=machine(32,16,8),small=machine(8,5);
const q=c.index.get('qwen2.5-coder:7b');
assert.equal(q.mode,'code');
assert.equal(c.index.get('qwen2.5-coder:1.5b-base').mode,'complete');
assert.equal(c.index.get('nomic-embed-text:latest').mode,'embed');
assert.equal(c.index.get('gemma3:1b').caps.includes('vision'),false);
assert.ok(c.index.get('gemma3:4b').caps.includes('vision'));
assert.equal(c.index.get('qwen3.5:4b').size,4);
assert.equal(c.index.get('qwen3.5:4b').min,3.3);
assert.equal(graphicsMemory(cpu).total,0);
assert.equal(graphicsMemory(gpu).total,8*GiB);
const adapters=mergeGraphics([{name:'NVIDIA RTX',type:'Dedicata'}],'NVIDIA RTX, 8192, 1024\nGPU 2, 4096, 2048');
assert.equal(adapters.length,2);
assert.equal(graphicsMemory({adapters}).free,GiB);
assert.equal(assess(q,cpu,cfg).level,'ram');
assert.equal(assess(q,gpu,cfg).level,'gpu');
assert.equal(assess(q,{...gpu,adapters},cfg).level,'ram');
assert.equal(assess(q,machine(32,3),cfg).level,'tight');
assert.equal(assess(q,small,cfg).level,'tight');
assert.equal(assess(c.index.get('qwen2.5-coder:32b'),small,cfg).level,'large');
assert.equal(assess(c.index.get('gpt-oss:120b-cloud'),gpu,cfg).level,'cloud');
assert.equal(assess({...q,mlx:true},gpu,cfg).level,'platform');
assert.ok(assess(q,gpu,{ctx:16384}).bytes>assess(q,gpu,cfg).bytes);
assert.equal(presets(small).find(p=>p.recommended).profile,'eco');
assert.equal(presets(cpu).find(p=>p.recommended).ctx,4096);
assert.equal(presets(gpu).find(p=>p.recommended).ctx,8192);
assert.equal(presets(machine(64,42,24)).find(p=>p.recommended).ctx,16384);
for(const p of presets(cpu)){
  assert.equal(p.threads,policy(p.profile,cpu.logical).threads);
  assert.equal(p.keep,limits(p.profile,cpu.logical,cpu.total).keep);
}
const models=[c.installed({name:'other/model:latest',caps:['embedding'],size:400e6}),
  c.installed({name:'qwen2.5-coder:7b',caps:['completion'],size:4.7e9})];
assert.equal(models[0].mode,'embed');
const list=opts=>browse(c,models,new Set([q.id]),cpu,cfg,{page:'home',filter:'all',term:'',...opts});
assert.equal(list().length,c.families.size+1);
assert.equal(list({filter:'installed'}).length,2);
assert.ok(list({filter:'absent'}).some(m=>m.family==='qwen2.5-coder'&&!m.installed));
assert.equal(list({page:'fav'})[0].id,q.id);
assert.ok(list({term:'qwen2.5-coder:7b-base-q3_K_M'}).some(m=>m.tag==='7b-base-q3_K_M'));
assert.ok(list({fits:true}).every(m=>m.fit.level==='ram'));
const suggestions=recommendations(c,models,gpu,cfg);
assert.equal(suggestions.length,4);
assert.equal(suggestions.find(r=>r.task==='Codice').model.id,q.id);
assert.ok(suggestions.every(r=>!r.model.cloud));
assert.equal(canonical('alice/demo'),'alice/demo:latest');
for(const id of ['bad.model/foo','../foo','a/b/c','https://foo','model:8b-cloud','cloud:latest','--unsafe','foo:tag:2','foo/../x','x;a','foo\nbar'])assert.equal(localName(id),false,id);

const sample='<a href="/library/demo:3b">demo:3b <span>2.1GB - 2.4GB</span> 32K Text, Image</a>'+
  '<a href="/library/demo:3b">demo:3b</a><a href="/library/demo:cloud">High Usage</a>'+
  '<a href="https://elsewhere.test/library/demo:1b">fake</a>';
const rows=parseRegistry(sample,'demo');
assert.deepEqual(rows[0].tags,[['3b',2400,32768,'v',2100],['cloud',0,0,'c',0]]);
assert.throws(()=>parseRegistry('<p>changed</p>'));
const updated=createCatalog([],rows);
assert.equal(updated.index.size,c.index.size+2);
assert.ok(updated.index.get('demo:3b').caps.includes('vision'));
const listen=async s=>{s.listen(0,'127.0.0.1');await once(s,'listening');return s.address().port};
let pulled='',asked,shows=0;
const model='alice/demo:latest';
const ollama=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const data=raw?JSON.parse(raw):{};
  const send=value=>res.end(JSON.stringify(value)+'\n');
  switch(req.url){
    case '/api/ps':return send({models:[]});
    case '/api/version':return send({version:'test'});
    case '/api/tags':return send({models:pulled?[{name:pulled,size:2e9,digest:'fixture'}]:[]});
    case '/api/pull':pulled=data.model;return send({status:'success'});
    case '/api/show':shows++;return send({capabilities:['completion','vision']});
    case '/api/chat':asked=data;return send({done:true,message:{content:'ok'}});
    default:assert.fail(req.url);
  }
});
const web=dashboard(await listen(ollama),mkdtempSync(join(tmpdir(),'lama-registry-')));
const origin='http://127.0.0.1:'+await listen(web);
const post=(path,data)=>fetch(origin+path,{method:'POST',headers:{'X-LamaDesk':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
const status=async()=>await (await fetch(origin+'/status')).json();
try{
  for(const name of ['registry.js','model-id.js','sizing.js','explorer.js','explorer.css','catalog.js'])assert.ok((await fetch(origin+'/'+name)).ok);
  assert.equal((await post('/registry',{family:'',confirm:true})).status,403);
  const install=id=>post('/install',{model:id,confirm:id});
  assert.equal((await install(model)).status,403);
  assert.ok((await post('/desk',{op:'save',id:'prefs:main',value:{id:'main',metered:false}})).ok);
  assert.equal((await post('/registry',{family:'demo'})).status,403);
  assert.equal((await post('/install',{model,confirm:'other'})).status,403);
  for(const id of ['remote:cloud','evil.com/demo','../demo','glm-5.3:latest'])assert.equal((await install(id)).status,403);
  assert.equal(pulled,'');
  assert.match(await (await install(model)).text(),/success/);
  assert.equal(pulled,model);
  assert.deepEqual((await status()).models[0].caps,['completion','vision']);
  assert.equal((await status()).models[0].name,model);
  assert.equal(shows,1);
  const profile=presets(gpu)[1];
  assert.ok((await post('/ask',{model,text:'ok',ctx:profile.ctx,profile:profile.profile})).ok);
  assert.equal(asked.options.num_ctx,8192);
  assert.equal(asked.options.num_thread,policy(profile.profile).threads);
  console.log('Catalogo, tag, profili, stime CPU/GPU, rete a consumo e installazione simulata OK');
}finally{web.close();ollama.close()}
