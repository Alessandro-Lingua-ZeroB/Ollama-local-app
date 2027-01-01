import {hardware,memoryManager,insertion} from './performance.mjs';
import {localName} from './public/model-id.js';
import {fetchRegistry} from './registry.mjs';
import {locateOllama} from './setup.mjs';
import {snapshot} from './public/registry.js';
import {createWorkspace,editSchema} from './workspace.mjs';
import {planSchema} from './public/agent.js';
import {reviewSchema} from './public/git-review.js';
import {apiRequest,styles,supports,tasks} from './public/api-examples.js';
import {createVault,helper} from './vault.mjs';
import {readdirSync} from 'node:fs';
import {homedir,cpus} from 'node:os';
import {execFile} from 'node:child_process';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { once } from 'node:events';

const root=fileURLToPath(new URL('.',import.meta.url));
const extDir=join(homedir(),'.vscode','extensions');
const ext=existsSync(extDir)?readdirSync(extDir).filter(x=>/^nettrash\.md-vscode-[\d.]+$/.test(x)).sort().at(-1):'';
const rich=ext?join(extDir,ext,'media','rich'):join(root,'vendor');
const vs=[join(root,'node_modules','monaco-editor','min','vs'),
  ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean).map(base=>join(base,'Microsoft Office','root','Office16','ACCMonaco','vs'))
].find(folder=>['loader.js','editor/editor.main.js','editor/editor.main.css'].every(f=>existsSync(join(folder,f))));
function gpu(){
  if(process.platform!=='win32')return null;
  return new Promise(ok=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',"(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Measure-Object -Property UtilizationPercentage -Maximum).Maximum"],{windowsHide:true,timeout:4000},(e,v)=>ok(e||!v.trim()?null:Number(v.trim()))));
}
const ticks=()=>cpus().reduce(([idle,total],c)=>[idle+c.times.idle,total+Object.values(c.times).reduce((a,b)=>a+b,0)],[0,0]);
const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'));
const protocolVersion=7;
const host = '127.0.0.1';
// The Windows desktop shell connects to port 3210. Environment overrides apply
// to web mode only unless an explicit --port argument is passed.
export function launchOptions(argv=process.argv,env=process.env){
  const value=name=>{
    const prefix='--'+name+'=';
    const found=argv.find(x=>String(x).startsWith(prefix));
    return found?String(found).slice(prefix.length):'';
  };
  const desktop=argv.includes('--desktop');
  const requestedPort=Number(value('port')||(desktop?'':env.LAMADESK_PORT)||3210);
  const port=Number.isInteger(requestedPort)&&requestedPort>0&&requestedPort<65536?requestedPort:3210;
  return {desktop,port,dataFolder:value('data')||env.LAMADESK_HOME||join(root,'.lamadesk')};
}
const launch=launchOptions();
const port=launch.port;
const address = 'http://' + host + ':' + port;
const dataFolder=launch.dataFolder;
const files = {'/':['index.html','text/html'], '/style.css':['style.css','text/css'],
  '/agent.js':['agent.js','text/javascript'],'/agent-ui.js':['agent-ui.js','text/javascript'],'/agent.css':['agent.css','text/css'],
  '/git-review.js':['git-review.js','text/javascript'],
  '/setup.js':['setup.js','text/javascript'],
  '/start.js':['start.js','text/javascript'],'/start.css':['start.css','text/css'],
  '/registry.js':['registry.js','text/javascript'],'/model-id.js':['model-id.js','text/javascript'],
  '/catalog.js':['catalog.js','text/javascript'],'/sizing.js':['sizing.js','text/javascript'],
  '/explorer.js':['explorer.js','text/javascript'],'/explorer.css':['explorer.css','text/css'],
  '/editor.js':['editor.js','text/javascript'],
  '/api.js':['api.js','text/javascript'],'/api-examples.js':['api-examples.js','text/javascript'],'/api.css':['api.css','text/css'],
  '/guide.js':['guide.js','text/javascript'],'/i18n.js':['i18n.js','text/javascript'],'/studio.css':['studio.css','text/css'],
  '/work.js':['work.js','text/javascript'],'/work.css':['work.css','text/css'],
  '/extra.css':['extra.css','text/css'],'/render.js':['render.js','text/javascript'],'/sw.js':['sw.js','text/javascript'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/app.js':['app.js','text/javascript'], '/art.js':['art.js','text/javascript'],
  '/lama.svg':['lama.svg','image/svg+xml']};
const fail = (message,status=400) => { throw Object.assign(new Error(message), {status}) };
const bounded = (n,min,max,def)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):def;
const cloudOnly=new Set(snapshot.filter(f=>f.tags.every(t=>t[3]?.includes('c'))).map(f=>f.name));
const local = m => !m.remote_model && !m.remote_host && !m.remote && m.details?.family !== 'cloud';

export function dashboard(apiPort=11434,folder=join(root,'.lamadesk'),locate=locateOllama) {
  let vault;
  const manage=memoryManager();
  const metadata=new Map();
  const work=createWorkspace();
  const store=()=>vault??=createVault(folder);
  const base='http://127.0.0.1:'+Number(apiPort);
  // For the first-run guide. Read from disk only when Ollama is unreachable or empty.
  const setup=()=>({...locate(),address:'127.0.0.1:'+Number(apiPort)});
  const web=http.createServer(async(req,res)=>{
    let lease;
    const ac=new AbortController();
    res.on('close',()=>ac.abort());
    const send=(obj,code=200)=>{
      if(res.destroyed) return;
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(obj));
    };
    async function call(path,body,ms=300000) {
      const multipart=body instanceof FormData;
      const response=await fetch(base+path,{
        method:body?'POST':'GET', redirect:'error',
        signal:AbortSignal.any([ac.signal,AbortSignal.timeout(ms)]),
        headers:body&&!multipart?{'Content-Type':'application/json'}:{},
        body:multipart?body:JSON.stringify(body)
      });
      if(!response.ok) {
        const info=await response.json().catch(()=>({}));
        fail(info.error?.message || info.error || 'Operazione non riuscita in Ollama.',502);
      }
      return response;
    }
    const json=async(...args)=>(await call(...args)).json();
    const tags=async()=> (await json('/api/tags',undefined,4000)).models.filter(m=>localName(m.name)&&local(m));
    try{
      res.setHeader('Cache-Control','no-store');
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('X-Frame-Options','DENY');
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      res.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=()');
      res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; media-src blob:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      const allowedHosts=[host+':'+res.socket.localPort,'localhost:'+res.socket.localPort];
      if(!allowedHosts.includes(req.headers.host) || (req.headers.origin && req.headers.origin!=='http://'+req.headers.host)) fail('Origine non consentita.',403);
      if(req.method==='GET'&&/^\/rich\/(highlight\.min\.js|katex\.min\.(js|css)|mermaid\.min\.js|fonts\/[\w-]+\.woff2?)$|^\/vs\/(?:[\w-]+\/)*[\w.-]+\.(js|css|ttf)$/.test(req.url)){
        if(req.url.startsWith('/vs/')&&!vs)fail('Editor assente',404);
        const p=join(req.url.startsWith('/vs/')?vs:rich,req.url.split('/').slice(2).join('/'));
        if(!existsSync(p))fail('Risorsa facoltativa assente',404);
        res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream');
        return res.end(await readFile(p));
      }
      if(req.method==='GET' && Object.hasOwn(files,req.url)){
        const [file,mime]=files[req.url];
        const src=await readFile(new URL('./public/'+file,import.meta.url));
        res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});
        return res.end(src);
      }
      if(req.method==='GET' && req.url==='/health') return send({app:'LamaDesk',version:protocolVersion,release:pkg.version});
      const token=req.headers['x-session'];
      if(req.method==='GET' && req.url==='/status'){
        store().guard(token);
        const [installed,ps,v]=await Promise.all([tags(),json('/api/ps',undefined,4000),json('/api/version',undefined,4000)]);
        // Older versions omit capabilities in /tags. Inspect missing ones locally,
        // with bounded parallelism and a cache tied to this exact digest.
        const pending=installed.filter(m=>!m.capabilities?.length);
        const inspect=async()=>{
          while(pending.length){
            const m=pending.shift();
            let detail=m.digest&&metadata.get(m.digest);
            if(!detail){
              const info=await json('/api/show',{model:m.name},4500).catch(()=>null);
              if(!info)continue;
              const key=info.model_info?.['general.architecture'];
              detail={caps:info.capabilities,remote:!local(info),context:info.model_info?.[key+'.context_length']};
              if(m.digest)metadata.set(m.digest,detail);
            }
            m.capabilities=detail.caps;m.remote=detail.remote;m.context=detail.context;
          }
        };
        await Promise.all(Array.from({length:Math.min(3,pending.length)},inspect));
        const usable=installed.filter(local);
        return send({version:v.version,monaco:!!vs,rich:existsSync(join(rich,'katex.min.js')),...(usable.length?{}:{setup:setup()}),models:usable.map(m=>{
          const p=ps.models.find(p=>p.name===m.name || p.digest && p.digest===m.digest);
          return {name:m.name,digest:m.digest,size:m.size,caps:m.capabilities,context:m.context,quant:m.details?.quantization_level,ram:p?.size||0,vram:p?.size_vram||0};
        }),endpoint:base});
      }
      if(req.method!=='POST'||!['/ask','/unload','/desk','/install','/custom','/vectors','/work','/registry','/try'].includes(req.url)) fail('Percorso non disponibile.',404);
      if(req.headers['content-type']!=='application/json' || req.headers['x-lamadesk']!=='1') fail('Richiesta non valida.',403);
      const parts=[]; let bytes=0;
      for await (const chunk of req){ bytes+=chunk.length; if(bytes>(req.url==='/desk'?350:96)*1024*1024)fail('Allegato troppo grande.',413);parts.push(chunk); }
      let data;
      try{data=JSON.parse(Buffer.concat(parts).toString())}catch{fail('JSON non valido.')}
      if(req.url==='/desk'){
        if(!data?.op)fail('Richiesta mancante');
        if(['parse','stats'].includes(data.op)){
          store().guard(token);
          if(data.op==='stats'&&data.hardware)return send(await hardware(data.profile));
          if(data.op==='parse'){
            const input=Buffer.from(data.data,'base64');
            if(input.length>24*1024*1024)fail('Allegato oltre 24 MB');
            return send(JSON.parse(await helper('extract',input,String(data.ext).slice(0,12))));
          }
          const a=ticks(),g=gpu();await sleep(420);const b=ticks();
          return send({cpu:Math.round(100*(1-(b[0]-a[0])/(b[1]-a[1]||1))),gpu:await g});
        }
        try{
          const r=await store().run(data,token);
          if(Buffer.isBuffer(r)){res.setHeader('Content-Type','application/zip');return res.end(r)}
          return send(r);
        }catch(e){if(e.status)throw e;fail('Errore di archivio locale. Controlla spazio e permessi.',500)}
      }
      store().guard(token);
      if(req.url==='/registry'){
        const prefs=await store().run({op:'read',id:'prefs:main'},token);
        if(prefs.item?.metered!==false||data?.confirm!==true)fail('Aggiornamento online bloccato.',403);
        return send({rows:await fetchRegistry(data.family,ac.signal)});
      }
      if(req.url==='/work'){
        try{return send(await work(data,store(),token,ac.signal))}
        catch(e){if(e.status)throw e;fail('Operazione non riuscita. Verifica permessi, percorso e disponibilità del file.',422)}
      }
      const model=data?.model;
      if(!localName(model))fail('Sono ammessi solo modelli locali.',403);
      async function pipe(path,payload){
        const r=await call(path,payload,6*3600000);
        res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'});
        for await(const part of r.body){if(res.destroyed)break;if(!res.write(part))await once(res,'drain',{signal:ac.signal})}
        res.end();
      }
      if(req.url==='/install'){
        if(cloudOnly.has(model.split(':')[0].toLowerCase()))fail('Questa famiglia è disponibile solo nel cloud.',403);
        const prefs=await store().run({op:'read',id:'prefs:main'},token);
        if(prefs.item?.metered!==false||data.confirm!==model)fail('Download bloccato.',403);
        return await pipe('/api/pull',{model,stream:true});
      }
      const entry=(await tags()).find(m=>m.name===model);
      if(!entry)fail('Modello non installato. Nessun download avviato.',409);
      const detail=await json('/api/show',{model},12000);
      if(!local(detail))fail('Il modello richiede un servizio remoto.',403);
      const caps=detail.capabilities||entry.capabilities||[];
      if(req.url==='/custom'){
        if(!localName(data.name)||!/^local-[a-z0-9-]+:latest$/.test(data.name)||(await tags()).some(m=>m.name===data.name))fail('Scegli un nome disponibile.');
        return await pipe('/api/create',{model:data.name,from:model,system:String(data.system).slice(0,5000),parameters:{temperature:bounded(data.temp,0,1.5,.5)},stream:true});
      }
      if(req.url==='/vectors'){
        if(!caps.includes('embedding')||!Array.isArray(data.input)||data.input.length>16||data.input.some(t=>typeof t!=='string'||t.length>4000))fail('Dati di ricerca non validi.');
        const r=await json('/api/embed',{model,input:data.input});
        return send({vectors:r.embeddings});
      }
      if(req.url==='/unload'){
        if(manage.busy(model))fail('Modello in uso. Attendi il termine della richiesta.',409);
        if(caps.includes('embedding'))await json('/api/embed',{model,input:[],keep_alive:0});
        else await json('/api/generate',{model,keep_alive:0,stream:false});
        return send({ok:true});
      }
      if(req.url==='/try'){
        const {style,task,prompt,messages}=data;
        if(!styles.some(([id])=>id===style)||!tasks.some(([id])=>id===task))fail('Richiesta API non valida.');
        if(!supports({caps},task)||task!=='embed'&&!caps.includes('completion'))fail('Questo modello non supporta il tipo di richiesta scelto.');
        // Only the tool trial continues a conversation. Ollama validates the message fields.
        if(messages!==undefined&&(task!=='tools'||!Array.isArray(messages)||!messages.length||messages.length>40||
          messages.some(m=>!['user','assistant','tool'].includes(m?.role))||JSON.stringify(messages).length>100000))fail('Messaggi non validi.');
        if(messages===undefined&&(typeof prompt!=='string'||!prompt.trim()||prompt.length>8000))fail('Scrivi un messaggio fino a 8.000 caratteri.');
        const plan=apiRequest({style,task,model,prompt,messages,thinking:caps.includes('thinking')});
        lease=await manage(model,entry.size,data.profile,json);
        const answer=await call(plan.path,plan.body);
        res.writeHead(200,{'Content-Type':(task!=='stream'?'application/json':style==='openai'?'text/event-stream':'application/x-ndjson')+'; charset=utf-8'});
        for await(const part of answer.body){if(res.destroyed)break;if(!res.write(part))await once(res,'drain',{signal:ac.signal})}
        await lease.finish();lease=null;
        return res.end();
      }
      const text=typeof data.text==='string'?data.text.trim():'';
      if(text.length>50000)fail('Testo troppo lungo. Riduci il messaggio a 50.000 caratteri.');
      const options={temperature:bounded(data.temp,0,1.5,0.6),num_ctx:[2048,4096,8192,16384].includes(data.ctx)?data.ctx:4096};
      if(data.mode==='audio'){
        if(!caps.includes('audio')||!data.wav)fail('Per la trascrizione servono un modello audio e un file WAV.');
        const bytes=Buffer.from(data.wav,'base64');
        if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')fail('File WAV non valido.');
        const form=new FormData();
        form.set('model',model);form.set('file',new Blob([bytes],{type:'audio/wav'}),'audio.wav');form.set('response_format','json');
        const result=await json('/v1/audio/transcriptions',form);
        return send({text:result.text});
      }
      if(!text)fail('Scrivi un messaggio.');
      if(data.mode==='embed'){
        if(!caps.includes('embedding'))fail('Modello non compatibile con la ricerca.');
        const doc=typeof data.doc==='string'?data.doc.trim():'';
        if(!doc||doc.length>60000)fail('Allega un documento di testo fino a 60.000 caratteri.');
        const chunks=[];
        for(let i=0;i<doc.length;i+=850) chunks.push(doc.slice(i,i+1000));
        const vectors=[];
        const input=['Instruct: Retrieve relevant passages for this query\nQuery: '+text,...chunks];
        for(let i=0;i<input.length;i+=8){
          const r=await json('/api/embed',{model,input:input.slice(i,i+8),keep_alive:'5m'});
          vectors.push(...r.embeddings);
        }
        const q=vectors.shift();
        const matches=chunks.map((body,i)=>({body,score:vectors[i].reduce((s,x,j)=>s+x*q[j],0)})).sort((a,b)=>b.score-a.score).slice(0,3);
        return send({text:matches.map((m,i)=>'**Passaggio '+(i+1)+' · similarità '+m.score.toFixed(3)+'**\n'+m.body).join('\n\n')});
      }
      if(!caps.includes('completion'))fail('Questo modello non supporta la generazione di testo.');
      const payload={model,options,stream:true,keep_alive:'5m'};
      if(data.workspaceEdit===true){payload.format=editSchema;options.num_predict=4096}
      else if(data.workspacePlan===true){payload.format=planSchema;options.num_predict=800}
      else if(data.workspaceReview===true){payload.format=reviewSchema;options.num_predict=1100}
      if(caps.includes('thinking'))payload.think=!!data.think;
      let path='/api/chat';
      if(data.mode==='complete'){
        path='/api/generate';
        const [before,...after]=data.text.split('<CURSOR>');
        payload.prompt=before; if(after.length)payload.suffix=after.join('<CURSOR>');
        payload.options.num_predict=after.length?96:512;
        if(payload.suffix?.trim()){
          payload.stream=false;
          const next=payload.suffix.trimStart().split(/\r?\n/)[0];
          if(next.length>=4)options.stop=['\n'+next,'\n\n'+next];
          if(/\breturn[ \t]*$/.test(before)&&/^\s*\n/.test(payload.suffix))options.stop=['\n'];
        }
      }else{
        const system=typeof data.system==='string'?data.system.slice(0,24000):'';
        const history=Array.isArray(data.history)?data.history.slice(-12).filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,6000)})):[];
        const last={role:'user',content:text};
        if(data.image||data.images?.length){
          if(!caps.includes('vision'))fail('Il modello non supporta immagini.');
          last.images=data.images||[data.image];
        }
        payload.messages=[...(system?[{role:'system',content:system}]:[]),...history,last];
      }
      lease=await manage(model,entry.size,data.profile,json);
      payload.keep_alive=lease.keep;
      options.num_thread=lease.threads;
      if(data.benchmark===true)options.num_predict=32;
      if(!payload.stream){
        const result=await json(path,payload);
        result.response=insertion(result.response||'',payload.suffix);
        await lease.finish();lease=null;
        res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'});
        return res.end(JSON.stringify(result)+'\n');
      }
      const response=await call(path,payload);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'});
      for await(const part of response.body) {
        if(res.destroyed)break;
        if(!res.write(part))await once(res,'drain',{signal:ac.signal});
      }
      await lease.finish();lease=null;
      res.end();
    }catch(error){
      if(lease)await lease.finish();
      if(res.destroyed)return;
      const message=error.status?error.message:error.name==='TimeoutError'?'Ollama non ha risposto in tempo.':'Ollama non raggiungibile. Avvialo e premi Aggiorna.';
      if(res.headersSent)res.end('\n'+JSON.stringify({error:message})+'\n');
      else if(req.url==='/status'&&(!error.status||error.status===502))
        // A refused connection means that nothing listens. Any other failure comes from a running process.
        send({error:message,setup:{...setup(),responding:error.cause?.code!=='ECONNREFUSED'}},error.status||503);
      else send({error:message},error.status||503);
    }
  });
  web.on('close',()=>vault?.close());
  return web;
}

async function start(){
  const desktop=process.argv.includes('--desktop');
  const open=()=>{
    if(!process.argv.includes('--open'))return;
    const command=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',address]]
      :process.platform==='darwin'?['open',[address]]:['xdg-open',[address]];
    try{spawn(command[0],command[1],{windowsHide:true,stdio:'ignore',detached:process.platform!=='win32'}).unref()}catch{}
  };
  const api=process.argv.includes('--isolated')?11439:11434;
  const server=dashboard(api,dataFolder);
  server.on('error',async e=>{
    if(!desktop&&e.code==='EADDRINUSE'){
      try{const info=await (await fetch(address+'/health',{redirect:'error'})).json();if(info.app==='LamaDesk'&&info.version===protocolVersion)return open();if(info.app==='LamaDesk')console.error('Chiudi la precedente versione di LamaDesk con Ctrl+C e riapri Avvia.cmd.')}catch{}
    }
    console.error('Porta '+port+' non disponibile.',e.message);if(desktop)process.exit(1);process.exitCode=1;
  });
  if(desktop){
    process.stdin.once('end',()=>{
      server.close(()=>process.exit(0));
      server.closeAllConnections();
      setTimeout(()=>process.exit(0),2000).unref();
    });
    process.stdin.resume();
  }
  server.listen(port,host,async()=>{
    if(desktop)console.log('LAMADESK_READY');
    console.log('LamaDesk '+pkg.version+'  |  '+address+'\nLascia aperta questa finestra. Premi Ctrl+C per uscire.');
    const ready=async()=>{try{return (await fetch('http://'+host+':'+api+'/api/version',{signal:AbortSignal.timeout(1400),redirect:'error'})).ok}catch{return false}};
    if(!await ready()){
      const child=spawn(locateOllama().path||'ollama',['serve'],{windowsHide:true,stdio:'ignore',
        env:{...process.env,OLLAMA_HOST:host+':'+api,OLLAMA_NO_CLOUD:'1',OLLAMA_NOPRUNE:'1'}});
      child.on('error',()=>console.error('Ollama non avviato. Segui la guida al primo avvio in LamaDesk.'));
      process.on('exit',()=>{if(child.pid&&child.exitCode===null)child.kill()});
      for(let i=0;i<16 && child.exitCode===null;i++){await sleep(250);if(await ready())break;}
    }
    if(desktop)console.log('LAMADESK_ONLINE');
    open();
  });
  process.once('SIGINT',()=>process.exit(0));
  process.once('SIGTERM',()=>process.exit(0));
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))start();
