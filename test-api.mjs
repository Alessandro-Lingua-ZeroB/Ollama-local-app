// Esegue gli esempi API così come vengono copiati, con curl, PowerShell, Python e Node.js.
// Senza opzioni usa un Ollama simulato. Con --real=MODELLO usa Ollama sulla porta 11434,
// oppure quella indicata con --port, e --embed=MODELLO aggiunge gli embedding. --task=tools limita la prova.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {apiRequest,examples,languages,literal,readLine,runTool,starters,styles,supports,tasks,tool} from './public/api-examples.js';
import {apiPage} from './public/api.js';
import {dashboard} from './server.mjs';

const option=name=>process.argv.find(x=>x.startsWith('--'+name+'='))?.slice(name.length+3);
const real=option('real'),embedModel=option('embed'),only=option('task'),windows=process.platform==='win32';
const folder=mkdtempSync(join(tmpdir(),'lama-examples-'));
const modules=[process.env.LAMADESK_NODE_MODULES,join(fileURLToPath(new URL('.',import.meta.url)),'node_modules')].find(x=>x&&existsSync(join(x,'openai')));
if(modules)symlinkSync(modules,join(folder,'node_modules'),'junction');
const works=(command,args)=>spawnSync(command,args,{encoding:'utf8',windowsHide:true}).status===0;
const first=(list,args)=>list.find(command=>works(command,args));
const pythonCommand=first(['python','python3'],['-c','import sys; sys.exit(sys.version_info<(3,8))']);
const shells={bash:!windows&&first(['bash'],['-c','command -v curl']),powershell:first(windows?['powershell.exe']:['pwsh'],['-NoProfile','-Command','exit 0']),python:pythonCommand,javascript:process.execPath};
const openai={python:!!pythonCommand&&works(pythonCommand,['-c','import openai']),javascript:!!modules};
const delicate='L\'app "costa" 5€? $HOME `id` $(id) %PATH% C:\\temp\\n è così! \'@ 🦙\n\'@\nFine';

// Gli esempi non devono cambiare il messaggio, qualunque carattere contenga.
{
  for(const [style] of styles)for(const [task] of tasks){
    const source={style,task,model:'qwen3.5:4b',prompt:delicate,thinking:true};
    const {path,body}=apiRequest(source);
    assert.ok(path.startsWith(style==='openai'?'/v1/':'/api/'));
    assert.deepEqual(JSON.parse(literal(body)),body);
    for(const [language] of languages)for(const block of examples({...source,language})){
      assert.ok(!/undefined|\[object/.test(block.code),style+' '+task+' '+language);
      if(language==='powershell')assert.ok(/^[\x00-\x7f]*$/.test(block.code),'PowerShell 5.1 richiede ASCII');
    }
  }
  assert.equal(apiRequest({style:'ollama',task:'chat',model:'a'}).body.think,undefined);
  assert.equal(apiRequest({style:'ollama',task:'chat',model:'a',thinking:true}).body.think,false);
  assert.equal(apiRequest({style:'openai',task:'chat',model:'a',thinking:true}).body.reasoning_effort,'none');
  assert.equal(apiRequest({style:'openai',task:'embed',model:'a',thinking:true}).body.reasoning_effort,undefined);
  assert.equal(examples({style:'ollama',task:'chat',model:'a',language:'python',windows:true}).at(-1).code,'python esempio.py');
  assert.match(examples({style:'ollama',task:'chat',model:'a',endpoint:'http://127.0.0.1:11439'})[0].code,/127\.0\.0\.1:11439\/api\/chat/);
  assert.equal(supports({caps:['completion']},'tools'),false);
  assert.equal(supports({caps:['embedding']},'chat'),false);
  assert.equal(runTool('get_temperature',{city:'Roma'}),'22°C');
  assert.equal(runTool('get_temperature',{city:'constructor'}),'Dato non disponibile');
  assert.equal(runTool('altro',{}),'Strumento sconosciuto');
  assert.equal(readLine('openai','data: [DONE]'),'');
  assert.throws(()=>readLine('ollama','{"error":"memoria esaurita"}'),/memoria esaurita/);
  console.log('Generatore · escape, indirizzo, capacità e strumento dimostrativo OK');
}

// Ollama simulato: rifiuta i campi fuori posto e spezza lo streaming anche a metà carattere.
const capabilities={'qwen3.5:4b':['completion','tools','thinking'],'solo-testo:1b':['completion'],'qwen3-embedding:0.6b':['embedding'],'remote:latest':['completion']};
const received=new Map();
function mockReply(path,data){
  const openaiStyle=path.startsWith('/v1/'),last=data.messages?.at(-1);
  if(path==='/api/embed'){assert.equal(typeof data.input,'string');return {model:data.model,embeddings:[[.1,.2,.3]]}}
  if(path==='/v1/embeddings'){
    const vector=[.1,.2,.3];
    return {object:'list',model:data.model,data:[{object:'embedding',index:0,embedding:data.encoding_format==='base64'?Buffer.from(new Float32Array(vector).buffer).toString('base64'):vector}],usage:{prompt_tokens:3,total_tokens:3}};
  }
  const allowed=openaiStyle?['model','messages','tools','stream','reasoning_effort']:['model','messages','tools','stream','think'];
  for(const key of Object.keys(data))assert.ok(allowed.includes(key),'Campo inatteso '+key);
  let message={role:'assistant',content:'La città è pronta.'};
  if(data.tools){
    assert.deepEqual(data.tools,[tool]);
    if(last.role==='user'){
      const call={id:'call_7',function:{name:'get_temperature',arguments:openaiStyle?'{"city":"Roma"}':{city:'Roma'}}};
      if(openaiStyle)call.type='function';
      message={role:'assistant',content:'',tool_calls:[call]};
    }else{
      assert.equal(last.role,'tool');
      const asked=data.messages.at(-2);assert.equal(asked.role,'assistant');
      if(openaiStyle){assert.equal(last.tool_call_id,asked.tool_calls[0].id);assert.equal(typeof asked.tool_calls[0].function.arguments,'string')}
      else{assert.equal(last.tool_name,'get_temperature');assert.equal(asked.tool_calls[0].function.arguments.city,'Roma')}
      message.content='A Roma ci sono '+last.content+'.';
    }
  }
  if(openaiStyle)return {id:'chatcmpl-1',object:'chat.completion',created:1,model:data.model,choices:[{index:0,message,finish_reason:message.tool_calls?'tool_calls':'stop'}],usage:{prompt_tokens:3,completion_tokens:5,total_tokens:8}};
  return {model:data.model,created_at:'2027-01-01T00:00:00Z',message,done:true,done_reason:'stop',eval_count:5};
}
async function sendStream(res,openaiStyle,model){
  const words=['La città ','è ','pronta.'];
  const line=(text,end)=>openaiStyle
    ?'data: '+JSON.stringify({id:'chatcmpl-1',object:'chat.completion.chunk',created:1,model,choices:[{index:0,delta:{role:'assistant',content:text},finish_reason:end?'stop':null}]})+'\n\n'
    :JSON.stringify({model,message:{role:'assistant',content:text},done:end})+'\n';
  const bytes=Buffer.from(words.map(w=>line(w,false)).join('')+line('',true)+(openaiStyle?'data: [DONE]\n\n':''));
  res.setHeader('Content-Type',openaiStyle?'text/event-stream':'application/x-ndjson');
  const middle=bytes.indexOf(Buffer.from('à'))+1;
  res.write(bytes.subarray(0,middle));await new Promise(ok=>setTimeout(ok,25));res.end(bytes.subarray(middle));
}
const mock=http.createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  const [,key='',path]=req.url.match(/^(?:\/run-([\w-]+))?(\/.*)$/);
  const reply=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
  try{
    const data=parts.length?JSON.parse(Buffer.concat(parts).toString()):{};
    switch(path){
      case '/api/version':return reply({version:'test'});
      case '/api/ps':return reply({models:[]});
      case '/api/tags':return reply({models:Object.entries(capabilities).map(([name,caps])=>({name,size:1e9,capabilities:caps}))});
      case '/api/show':return reply({capabilities:capabilities[data.model],remote_host:data.model==='remote:latest'?'altrove':''});
    }
    assert.equal(req.method,'POST');
    assert.match(req.headers['content-type'],/^application\/json/);
    received.set(key,[...(received.get(key)||[]),{path,body:data}]);
    if(data.messages?.at(-1).content==='errore')return reply(path.startsWith('/v1/')?{error:{message:'modello guasto'}}:{error:'modello guasto'},500);
    // Without "stream", /api answers in NDJSON and /v1 with a single object.
    if(path.startsWith('/v1/')?data.stream===true:data.stream!==false&&path!=='/api/embed')return await sendStream(res,path.startsWith('/v1/'),data.model);
    reply(mockReply(path,data));
  }catch(e){reply({error:e.message},400)}
});

async function execute(language,blocks,name){
  const outputs=[];
  for(const [index,block] of blocks.filter(b=>b.lang!=='shell').entries()){
    const file=name+'-'+index+({python:'.py',javascript:'.mjs',powershell:'.ps1',bash:'.sh'})[language];
    // Outside Windows the same command is available as curl.
    writeFileSync(join(folder,file),language==='powershell'&&!windows?block.code.replace('curl.exe','curl'):block.code);
    const args=language==='powershell'?['-NoProfile','-ExecutionPolicy','Bypass','-File',file]:[file];
    const child=spawn(shells[language],args,{cwd:folder,windowsHide:true,env:{...process.env,PYTHONUTF8:'1'}});
    const out=[],err=[];child.stdout.on('data',x=>out.push(x));child.stderr.on('data',x=>err.push(x));
    const [code]=await once(child,'close');
    const output=Buffer.concat(out).toString('utf8');
    assert.equal(code,0,name+'\n'+output+Buffer.concat(err).toString('utf8'));
    outputs.push(output);
  }
  return outputs;
}
const ready=(style,language)=>!!shells[language]&&(style!=='openai'||!(language in openai)||openai[language]);

async function page(port,ids){
  const nodes=new Map();
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{innerHTML:'',value:'',textContent:'',hidden:false,disabled:false});
    return nodes.get(id);
  };
  globalThis.document={querySelector:element};globalThis.window={};
  const origin='http://127.0.0.1:'+port,copied=[],store={};
  const headers={'X-LamaDesk':'1','Content-Type':'application/json'};
  const api=async(url,data,signal)=>{
    const res=await fetch(origin+url,{method:'POST',headers,body:JSON.stringify(data),signal});
    if(!res.ok)throw Error((await res.json()).error);
    return res;
  };
  const status=await (await fetch(origin+'/status')).json();
  const list=status.models.map(m=>({...m,id:m.name,installed:true})).filter(m=>ids.includes(m.id));
  const view=apiPage({api,models:()=>list,settings:()=>({profile:'balanced'}),online:()=>true,endpoint:()=>status.endpoint,
    read:()=>store.api||{},save:(key,value)=>store[key]=value,update:(node,html)=>{node.innerHTML=html},copy:text=>copied.push(text),
    btn:(act,text,id='')=>'<button data-do="'+act+'" data-id="'+id+'">'+text+'</button>',icon:()=>'',windows:false});
  view.show();
  return {view,element,copied,store,status,list};
}

let web;
try{
  if(real){
    const port=Number(option('port')||11434),endpoint='http://127.0.0.1:'+port;
    const info=await (await fetch(endpoint+'/api/show',{method:'POST',body:JSON.stringify({model:real})})).json();
    const thinking=!!info.capabilities?.includes('thinking');
    for(const [style] of styles)for(const [task] of tasks){
      const model=task==='embed'?embedModel:real;
      if(!model||only&&task!==only||task==='tools'&&!info.capabilities.includes('tools'))continue;
      for(const [language] of languages){
        if(!ready(style,language)){console.log('Saltato · '+style+' '+language);continue}
        const outputs=await execute(language,examples({endpoint,style,task,model,language,thinking:thinking&&task!=='embed'}),'real-'+style+'-'+task+'-'+language);
        for(const output of outputs){assert.ok(output.trim());assert.ok(!/"error"/.test(output),output)}
        console.log(style+' · '+task+' · '+language+' OK · '+outputs.at(-1).trim().replace(/\s+/g,' ').slice(-150));
      }
    }
    web=dashboard(port,mkdtempSync(join(tmpdir(),'lama-real-')));web.listen(0,'127.0.0.1');await once(web,'listening');
    const {view}=await page(web.address().port,[real]);
    for(const [style] of styles)for(const task of ['chat','stream',...(info.capabilities.includes('tools')?['tools']:[])].filter(t=>!only||t===only)){
      await view.handle('api-style',style);await view.handle('api-task',task);await view.run();
      assert.ok(!view.trial.error,view.trial.error);
      console.log('Prova dall’app · '+style+' · '+task+' · '+view.trial.steps.map(s=>s.call?'strumento '+JSON.stringify(s.call.args)+' → '+s.result:'risposta '+JSON.stringify(s.text.slice(0,120))).join(' | ')+(view.trial.note?' | '+view.trial.note:''));
    }
  }else{
    mock.listen(0,'127.0.0.1');await once(mock,'listening');
    const mockPort=mock.address().port,done=[],skipped=[];
    const jobs=[];
    for(const [language] of languages)jobs.push((async()=>{
      for(const [style] of styles){
        if(!ready(style,language)){skipped.push(language+(style==='openai'&&shells[language]?' con client openai':''));continue}
        for(const [task] of tasks){
          const name=[style,task,language].join('-'),model=task==='embed'?'qwen3-embedding:0.6b':'qwen3.5:4b';
          const source={style,task,model,prompt:delicate,thinking:task!=='embed'};
          const outputs=await execute(language,examples({...source,language,endpoint:'http://127.0.0.1:'+mockPort+'/run-'+name}),name);
          const calls=received.get(name),expected=apiRequest(source);
          assert.equal(calls[0].path,expected.path,name);
          const {encoding_format,...body}=calls[0].body;
          assert.deepEqual(body,expected.body,name);
          const text=outputs.join('\n'),curl=['bash','powershell'].includes(language);
          assert.doesNotMatch(text,/"error"/,name+text);
          if(task==='tools'){assert.equal(calls.length,2,name);assert.match(outputs.at(-1),/A Roma ci sono 22°C\./,name);assert.match(outputs[0],/get_temperature/,name)}
          else if(task==='embed')assert.match(text,curl?/0\.1,0\.2,0\.3/:/^3 dimensioni: \[\s*0\.1/,name);
          else if(task==='stream'&&curl)assert.match(text,/La città .*pronta\./s,name);
          else assert.match(text,/La città è pronta\./,name);
          done.push(name);
        }
      }
    })());
    await Promise.all(jobs);
    console.log('Esempi eseguiti · '+done.length+(skipped.length?' · non disponibili qui: '+skipped.join(', '):''));
    // In CI every runtime is expected, except Bash on Windows.
    if(process.env.CI)assert.deepEqual(skipped.filter(x=>!(windows&&x==='bash')),[]);

    web=dashboard(mockPort,mkdtempSync(join(tmpdir(),'lama-api-page-')));web.listen(0,'127.0.0.1');await once(web,'listening');
    const port=web.address().port;
    const post=(body,headers={})=>fetch('http://127.0.0.1:'+port+'/try',{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1',...headers},body:JSON.stringify(body)});
    const valid={style:'ollama',task:'chat',model:'qwen3.5:4b',prompt:'ciao'};
    const code=async(change,headers)=>(await post({...valid,...change},headers)).status;
    assert.equal(await code({}),200);
    assert.equal(await code({},{Origin:'https://example.invalid'}),403);
    assert.equal(await code({},{'X-LamaDesk':''}),403);
    assert.equal(await code({model:'fake:cloud'}),403);
    assert.equal(await code({model:'remote:latest'}),403);
    assert.equal(await code({model:'assente:1b'}),409);
    for(const bad of [{style:'altro'},{task:'pull'},{prompt:''},{prompt:'x'.repeat(8001)},{prompt:1},{model:'solo-testo:1b',task:'tools'},{model:'qwen3-embedding:0.6b'},{task:'embed'},
      {messages:[{role:'user',content:'ciao'}]},{task:'tools',messages:[]},{task:'tools',messages:[{role:'system',content:'x'}]},{task:'tools',messages:[null]}])
      assert.equal(await code(bad),400,JSON.stringify(bad).slice(0,80));
    for(const style of ['ollama','openai']){
      const failed=await post({...valid,style,prompt:'errore'});
      assert.equal(failed.status,502);assert.equal((await failed.json()).error,'modello guasto');
    }
    for(const path of ['/api.js','/api-examples.js','/api.css'])assert.equal((await fetch('http://127.0.0.1:'+port+path)).status,200);
    console.log('Server · origine, modelli locali, limiti ed errori di Ollama OK');

    const {view,element,copied,store,status}=await page(port,Object.keys(capabilities));
    assert.equal(status.endpoint,'http://127.0.0.1:'+mockPort);
    assert.match(element('#apiAddress').textContent,new RegExp(':'+mockPort+'/api$'));
    for(const [style] of styles)for(const [task] of tasks){
      await view.select(task==='embed'?'qwen3-embedding:0.6b':'qwen3.5:4b');
      await view.handle('api-style',style);await view.handle('api-task',task);
      const before=received.get('')?.length||0;
      await view.run();
      const sent=received.get('').slice(before),trial=view.trial;
      assert.ok(!trial.error,trial.error);
      // The trial sends the same request as the copied sample.
      assert.deepEqual(sent[0].body,apiRequest({style,task,model:sent[0].body.model,prompt:starters[task],thinking:task!=='embed'}).body);
      if(task==='tools'){
        assert.equal(sent.length,2);assert.equal(trial.steps[1].result,'22°C');
        assert.match(element('#apiTrial').innerHTML,/A Roma ci sono 22°C/);
      }else if(task==='embed')assert.match(element('#apiTrial').innerHTML,/Vettore di 3 dimensioni/);
      else assert.match(element('#apiTrial').innerHTML,/La città è pronta\./);
    }
    await view.select('solo-testo:1b');
    assert.equal(store.api.task,'chat');
    await view.handle('api-task','tools');
    assert.match(element('#apiNotice').innerHTML,/non dichiara di supportare le chiamate a strumenti/);
    assert.match(element('#apiNotice').innerHTML,/data-do="api-model" data-id="qwen3.5:4b"/);
    assert.equal(view.blocks.length,0);assert.match(element('#apiRun').innerHTML,/disabled/);
    await view.handle('api-model','qwen3.5:4b');await view.handle('api-task','chat');
    element('#apiPrompt').oninput({target:{value:'<b>"ciao"</b>'}});
    assert.match(element('#apiCode').innerHTML,/&lt;b&gt;/);assert.doesNotMatch(element('#apiCode').innerHTML,/<b>"ciao"/);
    await view.handle('api-copy','0');assert.equal(copied.at(-1),view.blocks[0].code);
    element('#apiPrompt').oninput({target:{value:'errore'}});await view.run();
    assert.match(element('#apiTrial').innerHTML,/role="alert">modello guasto/);
    console.log('Sezione API simulata OK · '+done.length+' esempi eseguiti, prova, strumenti, embedding, avvisi e copia');
  }
}finally{web?.close();web?.closeAllConnections();mock.close();mock.closeAllConnections();rmSync(folder,{recursive:true,force:true})}
