import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {execFileSync,spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {dashboard} from './server.mjs';
import {applyEdits} from './public/work.js';
import {reviewDiff,agentView,reviewView} from './public/agent-ui.js';
import {compare} from './public/render.js';
import {reviewInput,parseReview} from './public/git-review.js';
import {identifiers,rankChunk,parsePlan,planInput,sourcePrompt,validateScope,completionInput,generateEdits,mentionedSources,proposedChanges,excerpt} from './public/agent.js';

const terms=identifiers('Correggi il calcolo di getOrderTotal nella repo');
assert.equal(compare('hello\nworld','hello\ntest'),'  hello\n<del>− world</del>\n<ins>+ test</ins>\n');
const common='// shared\n'.repeat(2200);
const patch=reviewDiff(common+'before\n'+common,common+'<after>\n'+common);
assert.match(patch,/Righe 1-2197 invariate/);
assert.match(patch,/<i>2201<\/i><i><\/i>/);
assert.match(patch,/&lt;after&gt;/);assert.doesNotMatch(patch,/<after>|Confronto per blocchi/);
assert.match(reviewDiff(null,'line1\nline2\n'),/\+2<\/span>/);
assert.match(reviewDiff('x\n',null),/−1<\/span>/);
assert.match(reviewDiff('x\n','x'),/Rimosso a capo finale/);
const files=['src/Cart.java','a/config.js','b/config.js','src/mod.ts'];
assert.deepEqual([...mentionedSources(files,'Correggi Cart.java. e b/config.js#L15','at get(Cart.java:42)\nC:\\repo\\src\\mod.ts:92:3')],
  [['src/Cart.java',42],['b/config.js',15],['src/mod.ts',92]]);
assert.equal(mentionedSources(files,'config.js e secret.js').size,0);
assert.equal(mentionedSources(files,'', 'x'.repeat(60000)).size,0);
assert.equal(terms[0][0],'getordertotal');
assert.equal(rankChunk('Cart.java','class Cart {\nvoid getOrderTotal() {}}',terms).relativeLine,1);
assert.ok(rankChunk('cart.js','function getOrderTotal()',terms).score>rankChunk('altro.js','calcolo',terms).score);
const long={file:'Cart.java',text:'// commento\n'.repeat(2000)+'void getOrderTotal() {}\n',line:2001};
assert.deepEqual(excerpt('return a - b;\r\n// Bozza',2,128),{text:'return a - b;\n// Bozza',start:1,partial:false});
assert.deepEqual(excerpt('aaa\nbbb\nccc\nddd\neee',3,15),{text:'bbb\nccc\nddd\neee',start:2,partial:true});
assert.deepEqual(excerpt('aaa\nbbb\nccc\nddd\neee',5,11),{text:'ccc\nddd\neee',start:3,partial:true});
assert.deepEqual(excerpt('abcdef\n0123456789\nxyz',2,6),{text:'012345',start:2,partial:true});
const clip=sourcePrompt([long],2048,550);
assert.match(clip.text,/getOrderTotal/);assert.ok(clip.fragments[0].partial);
assert.throws(()=>sourcePrompt([long],2048,5000),/insufficiente/);
assert.throws(()=>parsePlan('not json',[]),/incompleto/);
const selected=parsePlan('{"steps":["test"],"sources":[0,2,99],"check":"node"}',[long,{file:'demo.js',line:2}]);
assert.deepEqual(selected.sources.map(x=>x.selected),[false,true]);
const oldPlan=agentView({repo:{branch:'nuovo'},icon:()=>'',task:{...selected,branch:'fix/<testo>',applied:[]},proposal:[]});
assert.match(oldPlan,/fix\/&lt;testo&gt;/);assert.match(oldPlan,/Riformula sul ramo corrente/);
assert.doesNotMatch(oldPlan,/Prepara modifiche/);
const undoView=reviewView({files:[{file:'test.mjs',before:'x',after:null}],undo:true},()=> '');
assert.match(undoView,/Conferma ripristino/);assert.doesNotMatch(undoView,/Modifica proposta|data-part/);
assert.throws(()=>validateScope([{file:'ignored.js',before:'',after:'x'}],[],new Set(['ignored.js'])),/selezione/);
assert.throws(()=>validateScope([{file:'Cart.java',before:'non presente',after:'x'}],clip.fragments,new Set()),/mostrato/);
assert.equal(completionInput('return a + b;',7,12),'return <CURSOR>;');
assert.throws(()=>completionInput('x<CURSOR>',1,1));
const sample={file:'calcolo.mjs',text:'export const somma = (a, b) => a - b;\n',line:1,hash:'abc'};
const winFile={file:'test.js',text:'prima\r\nseconda\r\nultima\r\n',hash:'snapshot'};
const change=(file,before,after)=>proposedChanges([{file,before,after}],new Map([[winFile.file,winFile]]),
  [{file:winFile.file,text:'prima\r\nseconda'}],new Set(['test.js','bozza.js']),applyEdits);
assert.equal(change('test.js','prima\nseconda','nuova')[0].base,winFile.text);
assert.throws(()=>change('test.js','ultima','nascosta'),/mostrato/);
assert.throws(()=>change('test.js','prima','prima'),/identico/);
assert.throws(()=>change('Bozza.js','','in conflitto'),/selezione/);
const goal='La funzione somma in calcolo.mjs restituisce un valore errato. Individua la causa e correggi solo l’operazione, mantenendo la firma e la formattazione.';
const params={goal,docs:[sample],ctx:4096,steps:['Correggi somma'],instructions:'',known:new Set([sample.file]),apply:applyEdits,signal:new AbortController().signal};
const edit=JSON.stringify({edits:[{file:sample.file,before:'a - b',after:'a + b'}]});
let attempts=0,reason='';
const recovered=await generateEdits({...params,generate:async()=>++attempts===1?'{}':edit,feedback:e=>reason=e});
assert.equal(attempts,2);assert.ok(reason);assert.equal(recovered[0].text,sample.text.replace('a - b','a + b'));
assert.equal(recovered[0].base,sample.text);
let failures=0;
await assert.rejects(generateEdits({...params,generate:async()=>{failures++;return '{}'},feedback(){}}),/non applicabile/);
assert.equal(failures,2);
console.log('Agente · ricerca, contesto, selezione, completamento e recupero errori OK');

if(process.argv.includes('--real')){
  const root=mkdtempSync(join(tmpdir(),'lama-agent-')),repo=join(root,'demo');
  execFileSync('git',['init','-q',repo],{windowsHide:true});
  const path=join(repo,sample.file);
  writeFileSync(path,sample.text);
  writeFileSync(join(repo,'somma.test.mjs'),"import {somma} from './calcolo.mjs';import assert from 'node:assert/strict'; assert.equal(somma(8,4),12);");
  const probe=dashboard(11446,join(root,'vault'));
  const child=spawn('ollama',['serve'],{windowsHide:true,stdio:'ignore',env:{...process.env,OLLAMA_NO_CLOUD:'1',OLLAMA_NOPRUNE:'1',OLLAMA_HOST:'127.0.0.1:11446'}});
  probe.listen(0,'127.0.0.1');await once(probe,'listening');
  const base='http://127.0.0.1:'+probe.address().port;
  const post=async(path,data)=>{
    const resp=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1'},body:JSON.stringify(data)});
    if(!resp.ok)throw Error(await resp.text());return resp;
  };
  try{
    let list=[];
    for(let i=0;i<30;i++){
      await delay(400);
      assert.equal(child.exitCode,null);
      try{list=(await (await fetch(base+'/status')).json()).models;if(list?.length)break}catch{}
    }
    const model=process.argv.includes('--small')?'qwen3.5:4b':'qwen2.5-coder:7b';
    assert.ok(list?.some(m=>m.name===model),'Modello non installato');
    const generate=async input=>{
      const response=await post('/ask',{model,think:false,temp:0,...input});
      return (await response.text()).trim().split('\n').map(l=>JSON.parse(l).message?.content||'').join('');
    };
    const review=reviewInput({ctx:4096,diffs:[{file:sample.file,before:sample.text.replace('a - b','a + b'),after:sample.text}]});
    const inspected=parseReview(await generate(review.request),review.refs);
    console.log(model,'· revisione Git',inspected);
    assert.ok(inspected.findings.some(f=>f.file===sample.file&&f.line===1),'Regressione di somma non individuata');
    let id;
    const work=async(op,options={})=>await (await post('/work',{op,id,...options})).json();
    id=(await work('open',{root:repo})).id;
    const run=async()=>work('test',{key:(await work('prepareTest',{test:'node'})).key,confirm:true});
    const failed=await run();assert.notEqual(failed.code,0);
    const hits=await work('search',{q:goal});
    const source=hits.rows.find(x=>x.file===sample.file);assert.ok(source);
    const docs=[{...await work('file',{file:source.file}),line:source.line}];
    const plan=parsePlan(await generate(planInput({...params,docs,log:failed.output})),docs);
    assert.ok(plan.sources[0].selected);
    console.log(model,'· piano',plan.steps);
    const changes=await generateEdits({...params,docs,steps:plan.steps,log:failed.output,generate,feedback:e=>console.log('Correzione',e)});
    // Run only the expected, vetted fixture. Never execute arbitrary model output.
    assert.equal(changes.length,1);assert.equal(changes[0].file,sample.file);
    assert.equal(changes[0].text.trim(),sample.text.replace('a - b','a + b').trim());
    const p=await work('preview',{list:changes});
    assert.equal(readFileSync(path,'utf8'),sample.text);
    const saved=await work('apply',{confirm:true,key:p.key,files:[sample.file]});
    const passed=await run();assert.equal(passed.code,0);
    const undo=await work('undo',{rev:saved.id});
    await work('apply',{confirm:true,key:undo.key});
    assert.equal(readFileSync(path,'utf8'),sample.text);
    console.log('Test fallito → piano Ollama → confronto → applicazione → test superato → ripristino OK');
  }finally{probe.close();probe.closeAllConnections();child.kill()}
}
