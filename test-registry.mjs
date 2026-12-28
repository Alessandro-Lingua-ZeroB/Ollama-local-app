// Run offline with "node test-registry.mjs". Add --online to check public metadata only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRegistry,fetchRegistry} from './registry.mjs';

const tag=(id,description,colon=':')=>'<a href="/library/demo'+colon+id+'">demo:'+id+' '+description+'</a>';
const read=html=>parseRegistry(html,'demo')[0].tags;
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
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push(url);
    assert.equal(options.redirect,'error');
    assert.equal(options.body,undefined);
    assert.equal(options.headers,undefined);
    if(url.endsWith('/library'))return new Response(Array.from({length:24},(_,i)=>'<a href="/library/sample'+i+'">sample</a>').join(''));
    if(url.endsWith('/demo/tags'))return new Response(tag('270m','292MB • 32K context window'));
    return new Response('unavailable',{status:503});
  });
  const signal=new AbortController().signal;
  await assert.rejects(fetchRegistry('../no',signal),{status:502});
  assert.equal(calls.length,0);
  assert.equal((await fetchRegistry('',signal)).length,24);
  assert.equal((await fetchRegistry('demo',signal))[0].tags[0][2],32768);
  await assert.rejects(fetchRegistry('offline',signal),{status:502});
  assert.deepEqual(calls,['https://ollama.com/library','https://ollama.com/library/demo/tags','https://ollama.com/library/offline/tags']);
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
