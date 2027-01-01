import {dashboard} from './server.mjs';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const tmp=fs.mkdtempSync(join(tmpdir(),'lama-dev-')),root=join(tmp,'prova con spazi');
fs.mkdirSync(root);
const git=(...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-c','core.hooksPath=','-c','core.autocrlf=false',...args],{cwd:root,windowsHide:true});
const save=(file,data)=>fs.writeFileSync(join(root,file),data);
const read=file=>fs.readFileSync(join(root,file),'utf8');
git('init','-q');
save('main.js','const demo = 1;\n');save('AGENTS.md','Usa sempre demo come costante di riferimento.\n');save('package.json',JSON.stringify({scripts:{test:'node --test'},dependencies:{lib:'^1.0'}}));save('.gitignore','ignore.js\n');
save('app.test.mjs',"import {test} from 'node:test';test('somma',()=>{});");
git('add','.');git('commit','-qm','base');
save('main.js','const demo = 2;\n');
save('note.md','quercia');save('.env','KEY=hidden');save('ignore.js','test');save('data.js','password = "example-test-value"');
save('pom.xml','<project><dependency><groupId>test</groupId><artifactId>demo</artifactId></dependency></project>');
fs.mkdirSync(join(root,'target'));save('target/class.java','no');
fs.mkdirSync(join(tmp,'outside'));fs.writeFileSync(join(tmp,'outside','foo.js'),'blocked');
try{fs.symlinkSync(join(tmp,'outside'),join(root,'external'),'junction')}catch(e){if(e.code!=='EPERM')throw e;console.log('Junction non disponibile. Prova con percorso escluso.');fs.mkdirSync(join(root,'external'));save('external/.git','blocked')}
const web=dashboard(11442,join(tmp,'store'));web.listen(0,'127.0.0.1');await once(web,'listening');
const base='http://127.0.0.1:'+web.address().port;
let id;
async function request(op,d={},url='/work'){
 const res=await fetch(base+url,{method:'POST',headers:{'X-LamaDesk':'1','Content-Type':'application/json'},body:JSON.stringify({op,id,...d})});
 const body=await res.json();
 if(!res.ok)throw Error(body.error);
 return body
}
try{
 const webFiles=['/','/work.js','/work.css','/agent.js','/agent-ui.js','/agent.css','/git-review.js','/start.js','/start.css','/editor.js'];
 if(!process.argv.includes('--backend'))for(const file of webFiles)assert.equal((await fetch(base+file)).status,200);
 const info=await request('open',{root});id=info.id;console.log(info.files,info.changes,info.tests);
 for(const f of ['ignore.js','target/class.java','.env','external/foo.js'])assert.ok(!info.files.includes(f));
 assert.ok(info.changes.some(x=>x.file==='main.js'));
 assert.ok(info.changes.some(x=>x.file==='note.md'));
 for(const file of ['../foo.js','data.js','.env','ignore.js','external/foo.js'])await assert.rejects(request('file',{file}));
 const query=await request('search',{q:'quercia'});assert.equal(query.rows[0].file,'note.md');
 const deps=await request('deps');assert.match(JSON.stringify(deps),/test:demo/);assert.match(JSON.stringify(deps),/lib/);
 const file='main.js',original=await request('file',{file});
 assert.equal((await request('diff',{file})).before,'const demo = 1;\n');
 const scope={branch:info.branch,head:info.head,files:[file,'note.md']};
 const reviewed=await request('gitReview',scope);
 assert.deepEqual(reviewed.map(d=>d.after),[original.text,'quercia']);
 const stamp={...scope,hashes:reviewed.map(d=>d.hash)};
 assert.ok((await request('gitReview',stamp)).valid);
 for(const files of [[],[file,file],['../bad.js'],['package.json'],['ignore.js'],[file,'data.js']]){
   await assert.rejects(request('gitReview',{...scope,files}),/esclus|sensibile/);
 }
 save('note.md','edited');
 await assert.rejects(request('gitReview',stamp),/cambiato/);
 save('note.md','quercia');
 await assert.rejects(request('gitReview',{...stamp,head:'abcd'}),/HEAD/);
 save('src con spazi.js','prima bozza\n');git('add','src con spazi.js');
 save('src con spazi.js','ultima bozza\n');
 git('rm','-q','app.test.mjs');
 fs.unlinkSync(join(root,'package.json'));
 const changes=(await request('refresh')).changes;
 const state=name=>changes.find(d=>d.file===name)?.state;
 assert.equal(state('src con spazi.js'),'A');
 assert.equal(state('app.test.mjs'),'D');assert.equal(state('package.json'),'D');
 const batch=await request('gitReview',{...scope,files:['src con spazi.js','package.json','app.test.mjs']});
 assert.equal(batch[0].before,'');assert.equal(batch[0].after,'ultima bozza\n');
 assert.ok(batch.slice(1).every(d=>d.before&&d.hash===null&&!d.after));
 git('restore','--staged','--worktree','app.test.mjs','package.json');
 git('rm','-fq','src con spazi.js');
 await request('refresh');
 const list=[{file,hash:original.hash,text:'const demo = 3;\n'},{file:'src/new.js',hash:null,text:'let x=2;'}];
 for(const file of ['../oops.js','.git/data.js','ignore.js','external/foo.js','C:/x.js','/x.js','foo.js:abc.js','secrets.yml','target/file.js','node_modules/lib.js'])await assert.rejects(request('preview',{list:[{file,hash:null,text:'x'}]}));
 const preview=()=>request('preview',{list});
 const p=await preview();await assert.rejects(request('apply',{key:p.key}));assert.equal(read(file),original.text);
 const previousBranch=await preview();
 const previousTest=await request('prepareTest',{test:'node',branch:info.branch});
 assert.equal(previousTest.branch,info.branch);
 git('checkout','-qb','altro-ramo');
 await assert.rejects(request('gitReview',stamp),/Ramo Git cambiato/);
 await assert.rejects(request('apply',{key:previousBranch.key,confirm:true}),/Ramo Git cambiato/);
 await assert.rejects(preview(),/Ramo Git cambiato/);
 await assert.rejects(request('prepareTest',{test:'node'}),/Ramo Git cambiato/);
 await request('refresh');
 await assert.rejects(request('test',{key:previousTest.key,confirm:true}),/Ramo Git cambiato/);
 await assert.rejects(request('preview',{list,branch:info.branch}),/Ramo Git cambiato/);
 git('checkout','-q',info.branch);
 await request('refresh');
 assert.equal(read(file),original.text);
 const stale=await preview();save(file,'external');await assert.rejects(request('apply',{key:stale.key,confirm:true}),/cambiato/);assert.equal(read(file),'external');save(file,original.text);
 const saved=await request('apply',{key:(await preview()).key,confirm:true});assert.equal(saved.saved,2);assert.equal(read(file),list[0].text);assert.equal(read('src/new.js'),list[1].text);
 assert.equal((await request('history'))[0].id,saved.id);
 const undo=await request('undo',{rev:saved.id});await request('apply',{key:undo.key,confirm:true});
 assert.equal(read(file),original.text);assert.ok(!fs.existsSync(join(root,'src/new.js')));
 for(const files of [[],['note.md'],[file,file]])await assert.rejects(request('apply',{confirm:true,key:(await preview()).key,files}));
 const part=await request('apply',{confirm:true,key:(await preview()).key,files:[file]});
 assert.equal(part.saved,1);assert.equal(read(file),list[0].text);assert.ok(!fs.existsSync(join(root,'src/new.js')));
 const restore=await request('undo',{rev:part.id});
 await assert.rejects(request('apply',{key:restore.key,confirm:true,files:[file]}));
 await request('apply',{key:(await request('undo',{rev:part.id})).key,confirm:true});
 assert.equal(read(file),original.text);
 console.log('Git, esclusioni, ricerca, dipendenze, conflitti, modifica e rollback OK');
 await assert.rejects(request('prepareTest',{test:'cmd'}));
 await assert.rejects(request('test',{confirm:true}));
 for(const test of ['node','npm']){
   if(!info.tests.some(t=>t.id===test))continue;
   const {key}=await request('prepareTest',{test});const result=await request('test',{key,confirm:true});
   assert.equal(result.code,0,result.output);console.log(result.label,'OK')
 }
 await request('close');await assert.rejects(request('file',{file}));
 if(!process.argv.includes('--backend'))await (await import('./test-studio.mjs')).testStudio(base,root);
}finally{web.close();web.closeAllConnections()}
