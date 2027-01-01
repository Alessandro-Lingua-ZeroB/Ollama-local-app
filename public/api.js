// API page: copyable samples and a trial that sends the same request.
import {apiRequest,defaultEndpoint,examples,languages,literal,maxRounds,readLine,readReply,runTool,starters,styles,supports,tasks,toolMessage,usable} from './api-examples.js';
import {esc,highlight} from './render.js';

const fallback={id:'qwen3.5:4b',name:'Qwen 3.5 4B',caps:['completion','tools','thinking']};
const fallbackEmbed={id:'qwen3-embedding:0.6b',name:'Qwen3 Embedding',caps:['embedding']};
const needs={tools:'le chiamate a strumenti',embed:'gli embedding',chat:'la generazione di testo',stream:'la generazione di testo'};
const elapsed=ms=>ms<1000?Math.round(ms)+' ms':(ms/1000).toLocaleString('it-IT',{maximumFractionDigits:1})+' s';

export function apiPage({api,models,settings,online,endpoint,read,save,update,copy,btn,icon,windows}){
  const $=id=>document.querySelector('#'+id);
  const stored=read('api',{});
  const known=(rows,id)=>rows.some(([key])=>key===id)?id:rows[0][0];
  let chosen=stored.model,style=known(styles,stored.style),task=known(tasks,stored.task);
  let language=languages.some(([key])=>key===stored.language)?stored.language:windows?'powershell':'bash';
  let blocks=[],trial=null,ready=false;
  const prompts={...starters};
  const remember=()=>save('api',{model:chosen,style,task,language});
  const installed=()=>models().filter(m=>m.installed&&usable(m));
  function current(){
    const pool=installed(),preferred=settings().defaultModel;
    return pool.find(m=>m.id===chosen)||pool.find(m=>m.id===preferred&&supports(m,task))||pool.find(m=>supports(m,task))||pool[0]||
      (task==='embed'?fallbackEmbed:fallback);
  }
  const base=()=>endpoint()||defaultEndpoint;
  const group=(act,rows,active)=>rows.map(([id,label])=>'<button type="button" data-do="'+act+'" data-id="'+id+'" aria-pressed="'+(id===active)+'">'+esc(label)+'</button>').join('');

  function build(){
    $('api').innerHTML='<div class="ap-head"><div><h1 id="apiHeading">API per sviluppatori</h1><p>Collega il tuo codice a Ollama. Esempi e prove usano il modello scelto e restano su questo computer.</p></div>'+
      '<div class="ap-address"><small>Indirizzo base</small><div><code id="apiAddress"></code><button type="button" class="icon" data-do="api-address" title="Copia indirizzo" aria-label="Copia indirizzo">'+icon('copy')+'</button></div></div></div>'+
      '<div class="ap-bar"><label>Modello<select id="apiModel"></select></label><div><span id="apiStyleLabel">Formato</span><div class="ap-switch" id="apiStyles" role="group" aria-labelledby="apiStyleLabel"></div></div></div>'+
      '<div class="ap-tabs" id="apiTasks" role="group" aria-label="Tipo di richiesta"></div><div id="apiNotice" role="status"></div>'+
      '<div class="ap-pair"><section class="ap-card"><h2>Prova dall’app</h2><label for="apiPrompt" id="apiPromptLabel"></label><textarea id="apiPrompt" rows="3" maxlength="8000"></textarea>'+
      '<div class="ap-run" id="apiRun"></div><div id="apiTrial" aria-live="polite"></div></section>'+
      '<section class="ap-card"><h2>Codice da copiare</h2><div class="ap-switch" id="apiLanguages" role="group" aria-label="Linguaggio"></div><div id="apiCode"></div></section></div>';
    $('apiModel').onchange=e=>select(e.target.value);
    $('apiPrompt').oninput=e=>{prompts[task]=e.target.value;paintCode()};
    $('apiPrompt').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();run()}};
    ready=true;fillPrompt();
  }
  function fillPrompt(){
    $('apiPrompt').value=prompts[task];
    $('apiPromptLabel').textContent=task==='embed'?'Testo da trasformare in vettore':'Messaggio per il modello';
  }
  function notice(m){
    if(!online())return icon('info')+'<span>Ollama non è raggiungibile. Puoi copiare gli esempi e usarli quando sarà avviato.</span>'+btn('reconnect','Riprova');
    const pool=installed();
    if(!pool.length)return icon('info')+'<span>Nessun modello installato. Gli esempi usano '+esc(m.id)+', che puoi scaricare dalla libreria.</span>'+btn('home','Apri libreria');
    if(supports(m,task))return '';
    const others=pool.filter(x=>supports(x,task)).slice(0,3);
    return icon('info')+'<span>'+esc(m.name)+' non dichiara di supportare '+needs[task]+'. '+(others.length?'Scegli un modello compatibile.':'Installa un modello compatibile dalla libreria.')+'</span>'+
      (others.length?others.map(x=>btn('api-model',x.name,x.id)).join(''):btn('home','Apri libreria'));
  }
  function paintCode(){
    const m=current();
    blocks=supports(m,task)?examples({endpoint:base(),style,task,model:m.id,prompt:prompts[task],thinking:m.caps.includes('thinking'),language,windows}):[];
    update($('apiCode'),blocks.map((b,i)=>'<figure><figcaption><span>'+esc(b.title)+'</span>'+btn('api-copy','Copia',i)+'</figcaption><pre><code>'+
      (['python','javascript'].includes(b.lang)||globalThis.window?.hljs?highlight(b.code,b.lang==='shell'?'bash':b.lang):esc(b.code))+'</code></pre></figure>').join('')||
      '<p class="ap-empty">Scegli un modello compatibile per vedere il codice.</p>');
  }
  const details=(title,data)=>'<details><summary>'+esc(title)+'</summary><pre>'+esc(literal(data))+'</pre></details>';
  function paintTrial(){
    if(!trial)return update($('apiTrial'),'');
    const rows=trial.steps.map(step=>{
      if(step.call)return '<li><strong>Esecuzione dello strumento</strong><code>'+esc(step.call.name+'('+JSON.stringify(step.call.args)+')')+'</code><span>La funzione dimostrativa restituisce <b>'+esc(step.result)+'</b></span></li>';
      const title=step.vector?'Vettore di '+step.vector.length+' dimensioni':step.calls?'Il modello chiede lo strumento':step.response||step.text?'Risposta del modello':'Richiesta in corso…';
      return '<li><strong>'+title+(step.ms?'<small>'+esc([elapsed(step.ms),step.tokens?step.tokens+' token':''].filter(Boolean).join(' · '))+'</small>':'')+'</strong>'+
        (step.vector?'<code>'+esc(step.vector.slice(0,5).map(n=>n.toFixed(4)).join(', '))+' …</code>':step.text?'<div class="ap-answer">'+esc(step.text)+'</div>':'')+
        details('Richiesta · POST '+step.path,step.body)+(step.response?details('Risposta JSON',step.response):'')+'</li>';
    }).join('');
    update($('apiTrial'),'<ol>'+rows+'</ol>'+(trial.note?'<p class="ap-note">'+esc(trial.note)+'</p>':'')+(trial.error?'<p class="ap-error" role="alert">'+esc(trial.error)+'</p>':''));
  }
  function paintRun(){
    const m=current(),possible=online()&&m.installed&&supports(m,task);
    update($('apiRun'),trial?.ac?btn('api-stop','Interrompi'):'<button type="button" class="primary" data-do="api-run" data-id="" '+(possible?'':'disabled')+'>'+icon('play')+'Invia richiesta</button><small>Ctrl+Invio</small>');
  }
  function paint(){
    if(!ready)build();
    const m=current(),pool=installed();
    $('apiAddress').textContent=base()+(style==='openai'?'/v1/':'/api');
    update($('apiModel'),(pool.length?pool:[m]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.id)+'</option>').join(''));
    $('apiModel').value=m.id;$('apiModel').disabled=!pool.length;
    update($('apiStyles'),group('api-style',styles,style));
    update($('apiTasks'),group('api-task',tasks,task));
    update($('apiLanguages'),group('api-language',languages,language));
    const message=notice(m);$('apiNotice').hidden=!message;update($('apiNotice'),message);
    paintCode();paintTrial();paintRun();
  }
  function reset(){trial?.ac?.abort();trial=null}
  function select(id){
    reset();chosen=id;
    const m=current();
    if(m.id===id&&!supports(m,task)){task=tasks.map(([key])=>key).find(key=>supports(m,key))||task;if(ready)fillPrompt()}
    remember();if(ready)paint();
  }

  async function run(){
    const m=current(),text=prompts[task].trim();
    if(trial?.ac||!online()||!m.installed||!supports(m,task))return;
    const ac=new AbortController(),job=trial={ac,steps:[]},thinking=m.caps.includes('thinking');
    // Fixed for the whole trial, even if the controls change meanwhile.
    const plan={style,task,model:m.id,prompt:text||starters[task]};
    const show=()=>{if(trial===job){paintTrial();paintRun()}};
    try{
      let messages;
      for(let round=0;round<maxRounds;round++){
        const step={...apiRequest({...plan,messages,thinking})},started=performance.now();
        job.steps.push(step);show();
        const res=await api('/try',{...plan,messages,profile:settings().profile},ac.signal);
        if(plan.task==='stream'){
          step.text='';
          const decoder=new TextDecoder();let rest='';
          const add=line=>{step.text+=readLine(plan.style,line)};
          for await(const chunk of res.body){
            const lines=(rest+decoder.decode(chunk,{stream:true})).split('\n');
            rest=lines.pop();lines.forEach(add);show();
          }
          add(rest);step.ms=performance.now()-started;break;
        }
        step.response=await res.json();step.ms=performance.now()-started;
        step.tokens=step.response.eval_count??step.response.usage?.completion_tokens;
        const reply=readReply(plan.style,plan.task,step.response);
        step.text=reply.text;
        if(plan.task==='embed')step.vector=reply.vector;
        if(plan.task!=='tools')break;
        if(!reply.calls.length){
          if(!round)job.note='Il modello ha risposto senza chiamare lo strumento. Riformula il messaggio o prova un altro modello.';
          break;
        }
        step.calls=reply.calls.length;
        const results=reply.calls.map(call=>({call,result:runTool(call.name,call.args)}));
        job.steps.push(...results);show();
        messages=[...step.body.messages,reply.message,...results.map(({call,result})=>toolMessage(plan.style,call,result))];
        if(round===maxRounds-1)job.note='Il modello ha continuato a chiedere strumenti. La prova si è fermata dopo '+maxRounds+' richieste.';
      }
    }catch(e){
      if(ac.signal.aborted)job.note='Prova interrotta.';else job.error=e.message;
    }finally{job.ac=null;show()}
  }

  return {
    show:paint,select,run,
    get blocks(){return blocks},get trial(){return trial},
    async handle(act,id){
      switch(act){
        case 'api-style':reset();style=known(styles,id);break;
        case 'api-task':reset();task=known(tasks,id);fillPrompt();break;
        case 'api-language':language=known(languages,id);break;
        case 'api-model':return select(id);
        case 'api-copy':return copy(blocks[id].code);
        case 'api-address':return copy($('apiAddress').textContent);
        case 'api-stop':trial?.ac?.abort();return;
        case 'api-run':return run();
      }
      remember();paint();
    }
  };
}
