// Run offline with "node test-registry.mjs". Add --online to check public metadata only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import tls from 'node:tls';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {parseRegistry,fetchRegistry} from './registry.mjs';
import {snapshot} from './public/registry.js';

const tag=(id,description,colon=':')=>'<a href="/library/demo'+colon+id+'">demo:'+id+' '+description+'</a>';
const read=html=>parseRegistry(html,'demo')[0].tags;
test('Le varianti del catalogo mantengono peso, contesto e compatibilità dopo un aggiornamento simulato',()=>{
  const links=snapshot.map(({name})=>'<a href="/library/'+name+'">'+name+'</a>').join('');
  assert.deepEqual(parseRegistry(links).map(f=>f.name),snapshot.map(f=>f.name));
  const size=mb=>mb>=1000?mb/1000+'GB':mb+'MB';
  const tokens=n=>n>=1048576?n/1048576+'M':n>=1024?n/1024+'K':n||'-';
  for(const {name,tags} of snapshot){
    const body=tags.map(([id,mb,ctx,flags='',min],i)=>{
      const label=name+':'+id;
      const weight=flags.includes('c')?'Low Usage':(min?size(min)+' - ':'')+size(mb);
      const input=flags.includes('v')?'Text, Image':'Text';
      const link='<a href="/library/'+name+(i%2?':':'%3A')+id+'">'+label;
      return link+(flags.includes('m')?' MLX':'')+' • '+weight+' • '+tokens(ctx)+' context window • '+input+' input</a>'+link+'</a>';
    }).join('');
    const [parsed]=parseRegistry(body,name);
    const expected=tags.map(([id,mb,ctx,flags='',min=0])=>[id,mb,ctx,flags.replace('d',''),min]);
    assert.deepEqual(parsed.tags,expected,name);
  }
});
test('Il numero di parametri non è una finestra di contesto',()=>{
  assert.deepEqual(read(tag('270m','292MB • 32K context window • Text input')), [['270m',292,32768,'',0]]);
  assert.deepEqual(read(tag('270m-mlx','<span>292MB</span><span>512</span> Text MLX')), [['270m-mlx',292,512,'m',0]]);
  assert.deepEqual(read(tag('270m','292MB • - context window • Text input')), [['270m',292,0,'',0]]);
  assert.deepEqual(read(tag('270m','')), [['270m',0,0,'',0]]);
});
test('Link equivalenti, doppioni, intervalli di peso e capacità',()=>{
  const rich=tag('4b-q4_K_M','<span>3.3GB - 4.0GB</span> 256K Text, Image','%3a');
  const short=tag('4b-q4_K_M','');
  for(const body of [rich+short,short+rich])
    assert.deepEqual(read(body),[['4b-q4_K_M',4000,262144,'v',3300]]);
  assert.deepEqual(read(tag('24b-cloud','256K Text, Image','%3A')), [['24b-cloud',0,262144,'cv',0]]);
  assert.deepEqual(read(tag('8b','8GB • 1M context window • Text input')), [['8b',8000,1048576,'',0]]);
});
test('Esclude host esterni, percorsi arbitrari e risposte prive di tag',()=>{
  assert.throws(()=>read('<a href="https://example.org/library/demo:1b">2GB</a>'),{status:502});
  assert.throws(()=>read('<a href="/library/demo%3A../x">2GB</a>'),{status:502});
  assert.throws(()=>read('<a href="/library/altro:1b">2GB</a>'),{status:502});
  assert.throws(()=>parseRegistry('<p>Pagina non disponibile</p>'),{status:502});
});
test('Solo metadati pubblici e nessun reindirizzamento',async t=>{
  const calls=[];
  const original=tls.getCACertificates?.('default');
  t.mock.method(https,'get',(url,options,receive)=>{
    calls.push(url);
    assert.equal(options.rejectUnauthorized,true);
    assert.equal(options.agent,undefined);
    assert.deepEqual(options.headers,{Accept:'text/html'});
    if(options.ca)assert.ok(original.every(c=>options.ca.includes(c)));
    const request=new EventEmitter();
    queueMicrotask(()=>{
      if(url.endsWith('/cert/tags'))return request.emit('error',Object.assign(Error(),{code:'UNABLE_TO_VERIFY_LEAF_SIGNATURE'}));
      const body=url.endsWith('/library')?Array.from({length:24},(_,i)=>'<a href="/library/sample'+i+'">sample</a>').join(''):
        tag('270m','292MB • 32K context window');
      const statusCode=url.endsWith('/offline/tags')?503:url.endsWith('/redirect/tags')?302:200;
      receive(Object.assign(Readable.from([Buffer.from(body)]),{statusCode,headers:{location:'https://example.org/'}}));
    });
    return request;
  });
  const signal=new AbortController().signal;
  await assert.rejects(fetchRegistry('../no',signal),{status:502});
  assert.equal(calls.length,0);
  assert.equal((await fetchRegistry('',signal)).length,24);
  assert.equal((await fetchRegistry('demo',signal))[0].tags[0][2],32768);
  await assert.rejects(fetchRegistry('offline',signal),{status:502});
  await assert.rejects(fetchRegistry('redirect',signal),{status:502,message:/HTTP 302/});
  await assert.rejects(fetchRegistry('cert',signal),{status:502,message:/certificato/});
  assert.deepEqual(calls,['https://ollama.com/library',...['demo','offline','redirect','cert'].map(name=>'https://ollama.com/library/'+name+'/tags')]);
  if(original)assert.deepEqual(tls.getCACertificates('default'),original);
});
if(process.argv.includes('--online'))test('Controllo esplicito su ollama.com senza download dei pesi',async()=>{
  const signal=AbortSignal.timeout(35000);
  const families=await fetchRegistry('',signal);
  assert.ok(families.some(f=>f.name==='gemma3'));
  const [family]=await fetchRegistry('gemma3',signal);
  const row=family.tags.find(([name])=>name==='270m');
  assert.ok(row&&row[1]>0&&row[2]>0&&row[2]<1048576,'Verifica i metadati della variante 270m sul sito ufficiale.');
  console.log(families.length+' famiglie · '+family.tags.length+' tag di '+family.name+' · 270m con '+row[2]+' token');
});
