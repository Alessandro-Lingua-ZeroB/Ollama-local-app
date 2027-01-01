import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,chmodSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {createVault,vaultSchemaVersion} from './vault.mjs';
import {allowed,testList} from './workspace.mjs';
import {indentSelection,toggleComment,commentMarker,autoIndent,duplicateLines,moveLines,deleteLines,changeRange} from './public/editor.js';
import {translateText,menuLangs} from './public/i18n.js';
import {pickRepoInstructions} from './public/work.js';
import {dashboard,launchOptions} from './server.mjs';

const temp=prefix=>mkdtempSync(join(tmpdir(),prefix));

// Archivio legacy senza user_version: la migrazione crea lo schema e conserva i dati.
{
  const folder=temp('lama-migrate-'),file=join(folder,'lamadesk.sqlite');
  const legacy=new DatabaseSync(file);
  legacy.exec('CREATE TABLE items (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE config(id INTEGER PRIMARY KEY, body TEXT)');
  const chat={id:'old',title:'Legacy',model:'qwen3.5:4b',messages:[{role:'user',content:'ciao'}]};
  legacy.prepare('INSERT INTO items VALUES(?,?)').run('chat:old',JSON.stringify(chat));
  legacy.close();
  const vault=createVault(folder);
  try{
    assert.deepEqual(vault.run({op:'read',id:'chat:old'},undefined).item,chat);
  }finally{vault.close()}
  const check=new DatabaseSync(file);
  assert.equal(Number(check.prepare('PRAGMA user_version').get().user_version),vaultSchemaVersion);
  check.close();
  const again=createVault(folder);again.close();
  const future=temp('lama-future-'),futureFile=join(future,'lamadesk.sqlite');
  const db=new DatabaseSync(futureFile);db.exec('PRAGMA user_version = '+(vaultSchemaVersion+5));db.close();
  assert.throws(()=>createVault(future),/più recente/);
  console.log('Migrazioni SQLite · archivio legacy, versione schema e rifiuto versioni future OK');
}

// Traduzioni dei menu per tutte le dieci lingue esposte nelle impostazioni.
{
  assert.deepEqual(menuLangs,['it','en','es','fr','de','pt','ca','ja','zh','tr']);
  for(const lang of menuLangs){
    const value=translateText(lang,'Impostazioni');
    assert.equal(typeof value,'string');
    assert.ok(value&&!value.includes('undefined'));
  }
  assert.equal(translateText('fr','Impostazioni'),'Paramètres');
  assert.equal(translateText('ja','Nuova chat'),'新しいチャット');
  assert.equal(translateText('xx','Impostazioni'),'Settings');
  assert.equal(translateText('en','Nome A-Z'),'Name A-Z');
  assert.equal(translateText('en','Nome A'+String.fromCharCode(0x2013)+'Z'),'Name A-Z');
  assert.equal(translateText('de','Cerca modello o attività…'),'Modelle oder Aufgaben suchen…');
  assert.equal(translateText('en','Testo sconosciuto'),'Testo sconosciuto');
  assert.equal(translateText('en','Impostazioni'),'Settings');
  const source=readFileSync(new URL('./public/i18n.js',import.meta.url),'utf8');
  assert.ok(!/[\u2013\u2014]/.test(source),'nessun trattino lungo o medio nei cataloghi');
  console.log('Interfaccia multilingue · dieci lingue, fallback inglese e normalizzazione OK');
}

// Opzioni di avvio: porta e cartella dati configurabili, desktop fisso su 3210.
{
  const defaults=launchOptions(['node','server.mjs'],{});
  assert.equal(defaults.desktop,false);
  assert.equal(defaults.port,3210);
  assert.match(defaults.dataFolder,/\.lamadesk$/);
  assert.equal(launchOptions(['node','server.mjs','--port=4500'],{}).port,4500);
  assert.equal(launchOptions(['node','server.mjs'],{LAMADESK_PORT:'4600'}).port,4600);
  assert.equal(launchOptions(['node','server.mjs','--port=4700'],{LAMADESK_PORT:'4600'}).port,4700);
  assert.equal(launchOptions(['node','server.mjs','--desktop'],{LAMADESK_PORT:'4600'}).port,3210);
  assert.equal(launchOptions(['node','server.mjs','--desktop','--port=4800'],{}).port,4800);
  for(const bad of ['0','65536','-2','abc','3.5'])assert.equal(launchOptions(['node','server.mjs','--port='+bad],{}).port,3210);
  assert.equal(launchOptions(['node','server.mjs','--data=/tmp/lama-test'],{}).dataFolder,'/tmp/lama-test');
  assert.equal(launchOptions(['node','server.mjs'],{LAMADESK_HOME:'/tmp/lama-env'}).dataFolder,'/tmp/lama-env');
  assert.equal(launchOptions(['node','server.mjs','--data=/tmp/arg'],{LAMADESK_HOME:'/tmp/env'}).dataFolder,'/tmp/arg');
  assert.equal(launchOptions(['node','server.mjs','--desktop'],{}).desktop,true);
  console.log('Avvio configurabile · porta e cartella dati, precedenza argomenti, ambiente e modalità desktop OK');
}

// Helper dell'editor: rientro, commenti e a capo automatico.
{
  const indented=indentSelection('a\nb\nc',0,3,false);
  assert.equal(indented.text,'  a\n  b\nc');
  assert.equal(indented.changed,true);
  assert.equal(indented.text.slice(indented.start,indented.end),'a\n  b');
  const outdented=indentSelection('  a\n\tb\nc',0,7,true);
  assert.equal(outdented.text,'a\nb\nc');
  assert.equal(outdented.changed,true);
  const single=indentSelection('  foo',2,2,true);
  assert.equal(single.text,'foo');
  assert.equal(single.start,0);
  assert.equal(single.end,0);
  assert.equal(indentSelection('',0,0,false).changed,false);

  assert.equal(commentMarker('src/app.ts'),'//');
  assert.equal(commentMarker('scripts/run.py'),'#');
  assert.equal(commentMarker('Dockerfile'),'#');
  assert.equal(commentMarker('query.sql'),'--');
  assert.equal(commentMarker('core.clj'),';');
  assert.equal(commentMarker('index.html'),null);
  const commented=toggleComment('const a = 1;\n\nconst b = 2;',0,29,'//');
  assert.equal(commented.text,'// const a = 1;\n\n// const b = 2;');
  assert.equal(commented.commented,true);
  const restored=toggleComment(commented.text,0,commented.text.length,'//');
  assert.equal(restored.text,'const a = 1;\n\nconst b = 2;');
  assert.equal(restored.commented,false);
  assert.equal(toggleComment('  x',0,3,'//').text,'  // x');
  assert.equal(toggleComment('  // x',0,7,'//').text,'  x');
  assert.equal(toggleComment('x',0,1,null).changed,false);

  const opened=autoIndent('if (ok) {',9,9);
  assert.equal(opened.text,'if (ok) {\n  ');
  assert.equal(opened.cursor,opened.text.length);
  const nested=autoIndent('  if (ok) {',11,11);
  assert.equal(nested.text,'  if (ok) {\n    ');
  const plain=autoIndent('  foo();',8,8);
  assert.equal(plain.text,'  foo();\n  ');
  assert.equal(plain.cursor,11);
  const python=autoIndent('def f():',8,8);
  assert.equal(python.text,'def f():\n  ');

  const dup=duplicateLines('a\nb\nc',2,3);
  assert.equal(dup.text,'a\nb\nb\nc');
  assert.equal(dup.text.slice(dup.start,dup.end),'b');
  const dupMulti=duplicateLines('x\na\nb\ny',2,5);
  assert.equal(dupMulti.text,'x\na\nb\na\nb\ny');
  assert.equal(dupMulti.text.slice(dupMulti.start,dupMulti.end),'a\nb');
  assert.equal(duplicateLines('',0,0).text,'\n');

  const movedUp=moveLines('a\nb\nc',2,3,-1);
  assert.equal(movedUp.text,'b\na\nc');
  assert.equal(movedUp.text.slice(movedUp.start,movedUp.end),'b');
  const movedDown=moveLines('a\nb\nc',2,3,1);
  assert.equal(movedDown.text,'a\nc\nb');
  assert.equal(movedDown.text.slice(movedDown.start,movedDown.end),'b');
  const blockDown=moveLines('a\nb\nc\nd',2,5,1);
  assert.equal(blockDown.text,'a\nd\nb\nc');
  assert.equal(blockDown.text.slice(blockDown.start,blockDown.end),'b\nc');
  assert.equal(moveLines('a\nb',0,1,-1).changed,false);
  assert.equal(moveLines('a\nb',2,3,1).changed,false);

  const deleted=deleteLines('a\nb\nc',2,3);
  assert.equal(deleted.text,'a\nc');
  assert.equal(deleted.start,2);
  assert.equal(deleteLines('a\nb',0,1).text,'b');
  assert.equal(deleteLines('a\nb',2,3).text,'a');
  assert.equal(deleteLines('only',0,4).text,'');
  assert.equal(deleteLines('a\n\nb',2,2).text,'a\nb');
  assert.equal(deleteLines('',0,0).changed,false);

  assert.deepEqual(changeRange('a\nb\nc','b\na\nc'),{start:0,end:3,text:'b\na'});
  assert.deepEqual(changeRange('a\nb\nc','a\nc'),{start:2,end:4,text:''});
  assert.deepEqual(changeRange('a\nc','a\nb\nc'),{start:2,end:2,text:'b\n'});
  assert.deepEqual(changeRange('same','same'),{start:4,end:4,text:''});
  console.log('Editor · rientri, commenti, a capo automatico, duplicazione, spostamento, cancellazione righe e intervalli di modifica OK');
}

// Istruzioni della repo da AGENTS.md.
{
  assert.equal(pickRepoInstructions({},'  Usa Java 8\n'),'Usa Java 8');
  assert.equal(pickRepoInstructions({instructions:'Gia presente'},'Nuove'),'');
  assert.equal(pickRepoInstructions({instructionsLoaded:true},'Nuove'),'');
  assert.equal(pickRepoInstructions({},'   '),'');
  assert.equal(pickRepoInstructions({},'x'.repeat(5000)).length,4000);
  assert.equal(pickRepoInstructions({instructions:'',instructionsLoaded:true},'x'),'');
  console.log('Istruzioni repository · caricamento AGENTS.md una sola volta OK');
}

// Estensioni ammesse e rilevamento test runner per più ecosistemi.
{
  for(const file of ['src/main.zig','Dockerfile','Justfile','infra/main.tf','app/page.astro','db/schema.prisma','src/app.mjs'])
    assert.ok(allowed(file),file);
  for(const file of ['.env','secrets.yml','node_modules/lib.js','app.min.js','../escape.js','target/out.java'])
    assert.ok(!allowed(file),file);

  const bin=temp('lama-bin-'),suffix=process.platform==='win32'?'.exe':'';
  const names=['npm','mvn','gradle','python','pytest','dotnet','go','cargo','swift','mix','deno','phpunit'];
  for(const name of names){
    const path=join(bin,name+suffix);
    writeFileSync(path,process.platform==='win32'?'':`#!/bin/sh\nexit 0\n`);
    if(process.platform!=='win32')chmodSync(path,0o755);
  }
  const oldPath=process.env.PATH;
  process.env.PATH=bin+(process.platform==='win32'?';':':')+oldPath;
  try{
    const files=['main.js','main.go','go.mod','Cargo.toml','lib.rs','app.py','Package.swift','mix.exs','deno.json','src/app.php','demo.csproj','pom.xml','build.gradle','package.json'];
    const r={files,allowed:new Set(files)};
    const ids=testList(r).map(x=>x[0]);
    for(const id of ['node','npm','mvn','gradle','python','pytest','dotnet','go','cargo','swift','mix','deno','phpunit'])
      assert.ok(ids.includes(id),'runner mancante: '+id);
    const go=testList(r).find(x=>x[0]==='go');
    assert.equal(go[1],'go test ./...');
    const cargo=testList(r).find(x=>x[0]==='cargo');
    assert.deepEqual(cargo[3],['test','--offline']);
    const minimal={files:['readme.md'],allowed:new Set(['readme.md'])};
    assert.deepEqual(testList(minimal),[]);
  }finally{process.env.PATH=oldPath}
  console.log('Workspace · estensioni ammesse e runner Node, Python, Go, Rust, Swift, Elixir, Deno, PHP, .NET, Java OK');
}

// Intestazioni di sicurezza, versione e controlli sulle richieste HTTP.
{
  const store=temp('lama-http-');
  const web=dashboard(11442,store);web.listen(0,'127.0.0.1');await once(web,'listening');
  const base='http://127.0.0.1:'+web.address().port;
  try{
    const home=await fetch(base+'/');
    assert.equal(home.status,200);
    assert.equal(home.headers.get('x-frame-options'),'DENY');
    assert.equal(home.headers.get('referrer-policy'),'no-referrer');
    assert.equal(home.headers.get('cross-origin-resource-policy'),'same-origin');
    assert.equal(home.headers.get('x-content-type-options'),'nosniff');
    assert.match(home.headers.get('content-security-policy'),/default-src 'self'/);
    const health=await (await fetch(base+'/health')).json();
    assert.equal(health.app,'LamaDesk');
    assert.equal(health.version,6);
    assert.equal(health.release,JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version);
    const i18n=await fetch(base+'/i18n.js');
    assert.equal(i18n.status,200);
    assert.match(i18n.headers.get('content-type'),/text\/javascript/);
    assert.match(await i18n.text(),/translateText/);
    const noHeader=await fetch(base+'/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(noHeader.status,403);
    const badOrigin=await fetch(base+'/ask',{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1',Origin:'http://evil.example'},body:'{}'});
    assert.equal(badOrigin.status,403);
    const badType=await fetch(base+'/ask',{method:'POST',headers:{'Content-Type':'text/plain','X-LamaDesk':'1'},body:'{}'});
    assert.equal(badType.status,403);
    const missing=await fetch(base+'/manca',{method:'POST',headers:{'Content-Type':'application/json','X-LamaDesk':'1'},body:'{}'});
    assert.equal(missing.status,404);
    const unauthorized=await fetch(base+'/work',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(unauthorized.status,403);
  }finally{web.close();web.closeAllConnections()}
  console.log('Server HTTP · intestazioni, versione, file statici e rifiuto di richieste non valide OK');
}

console.log('Hardening · migrazioni, traduzioni, editor, istruzioni, runner e server OK');
