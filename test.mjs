import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dashboard } from './server.mjs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const real=process.argv.includes('--real');
let mock,ollama;
const calls=[];
const listen=async s=>{s.listen(0,'127.0.0.1');await once(s,'listening');return s.address().port};
let api;
if(real){
  api=11442;
  ollama=spawn('ollama',['serve'],{windowsHide:true,stdio:'ignore',env:{...process.env,OLLAMA_NO_CLOUD:'1',OLLAMA_NOPRUNE:'1',OLLAMA_HOST:'127.0.0.1:'+api}});
  for(let i=0;i<30;i++){
    await sleep(400);
    try{if((await fetch('http://127.0.0.1:'+api+'/api/tags',{signal:AbortSignal.timeout(1500)})).ok)break}catch{}
  }
  assert.equal(ollama.exitCode,null);
}else{
  const variants={'qwen3.5:4b':['vision','completion','thinking'],'qwen3-embedding:0.6b':['embedding'],'qwen2.5-coder:1.5b-base':['completion'],'gemma4:e2b':['audio','completion'],'remote:latest':['completion'],'fake:cloud':[]};
  mock=http.createServer(async(req,res)=>{
    const parts=[];for await(const p of req)parts.push(p);
    const raw=Buffer.concat(parts).toString();
    const data=raw.startsWith('{')?JSON.parse(raw):{};
    calls.push([req.url,data]);
    function send(x){res.end(JSON.stringify(x))}
    switch(req.url){
      case '/api/version':return send({version:'test'});
      case '/api/tags':return send({models:Object.keys(variants).map(name=>({name,size:1e9,capabilities:variants[name]}))});
      case '/api/ps':return send({models:[]});
      case '/api/show':return send({capabilities:variants[data.model],remote_host:data.model==='remote:latest'?'fake':''});
      case '/api/generate':return send({response:'world',done:true});
      case '/api/embed':return send({embeddings:data.input.map(()=>[1,0])});
      case '/v1/audio/transcriptions':assert.match(raw,/gemma4:e2b/);return send({text:'ok'});
      case '/api/chat':return send({message:{content:'Madrid'},done:true});
      default:throw Error('Chiamata inattesa '+req.url);
    }
  });
  api=await listen(mock);
}
const web=dashboard(api,mkdtempSync(join(tmpdir(),'lama-api-')));
try{
  const base='http://127.0.0.1:'+await listen(web);
  const post=(body,path='/ask',extra={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1',...extra},body:JSON.stringify(body)});
  assert.equal((await post({model:'qwen3.5:4b'},'/install')).status,403);
  for(const path of ['/','/render.js','/guide.js','/studio.css','/extra.css','/manifest.webmanifest','/sw.js','/art.js','/app.js','/style.css','/lama.svg']) assert.equal((await fetch(base+path)).status,200);
  const status=async()=>await (await fetch(base+'/status')).json();
  const result=await status();console.log(result);
  assert.ok(result.models.some(m=>m.name==='qwen3.5:4b'));
  assert.ok(!result.models.some(m=>m.name.endsWith(':cloud')));
  const model='qwen3.5:4b';
  assert.equal((await post({model:'fake:cloud'})).status,403);
  assert.equal((await post({model:'missing:1b'})).status,409);
  assert.equal((await post({model},'/api/pull')).status,404);
  assert.equal((await post({model},'/ask',{Origin:'https://example.invalid'})).status,403);
  assert.equal((await post({model},'/ask',{'X-LamaDesk':''})).status,403);
  const answer=await post({model,text:'Rispondi con una sola parola. Qual è la capitale della Spagna?',temp:0,think:false});
  const body=await answer.text();
  assert.equal(answer.status,200,body);
  const records=body.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(records.at(-1).done,true);
  const text=records.map(m=>m.message?.content).join('');
  assert.match(text,/Madrid/i);
  console.log('Risposta:',text);
  if(real)assert.ok((await status()).models.find(m=>m.name===model).ram>0);
  else{
    assert.equal((await post({model:'remote:latest',text:'Hi'})).status,403);
    assert.equal((await post({model:'qwen2.5-coder:1.5b-base',text:'ciao<CURSOR>fine',mode:'complete'})).status,200);
    assert.equal(calls.findLast(([url])=>url==='/api/generate')[1].suffix,'fine');
    const emb=await post({model:'qwen3-embedding:0.6b',text:'SQL',mode:'embed',doc:'tabella'});
    assert.match((await emb.json()).text,/tabella/);
    const audio=await post({model:'gemma4:e2b',mode:'audio',wav:Buffer.from('RIFF0000WAVE').toString('base64')});
    assert.equal((await audio.json()).text,'ok');
    assert.equal((await post({model, image:'abc',text:'descrivi'})).status,200);
    assert.deepEqual(calls.findLast(([url])=>url==='/api/chat')[1].messages.at(-1).images,['abc']);
    assert.equal((await post({model,text:'diff',workspaceReview:true})).status,200);
    const review=calls.findLast(([url])=>url==='/api/chat')[1];
    assert.deepEqual(review.format.properties.findings.items.required,['ref','severity','problem','fix']);
    assert.equal(review.options.num_predict,1100);
  }
  if(real){
    const changes=await post({model,workspaceEdit:true,think:false,temp:0,text:'Return exactly one edit for file main.js replacing the unique text "const n = 1;" with "const n = 2;".'});
    assert.equal(changes.status,200);
    const lines=(await changes.text()).trim().split('\n').map(l=>JSON.parse(l));
    const reply=JSON.parse(lines.map(l=>l.message?.content||'').join(''));
    assert.equal(reply.edits[0].file,'main.js');assert.match(reply.edits[0].after,/2/);console.log('Proposta Qwen su codice:',reply);
  }
  assert.equal((await post({model},'/unload')).status,200);
  if(real){await sleep(1100);assert.equal((await status()).models.find(m=>m.name===model).ram,0)}
  console.log('Controlli completati.');
}finally{
  web.close();mock?.close();ollama?.kill();
}
