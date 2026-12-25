import {createVault,helper} from './vault.mjs';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const temp=()=>mkdtempSync(join(tmpdir(),'lama-storage-'));
const root=temp(),pass='prova del backup 2026';
let v=createVault(root),t;
const run=(op,args={})=>v.run({op,...args},t);
const content='Dettaglio riservato',data=Buffer.from('Originale').toString('base64');
const chat={id:'a',rev:1,model:'example',title:content,messages:[{role:'user',content,files:[{id:'one'}]}]};
try{
 run('save',{id:'file:one',value:{id:'one',data}});
 run('save',{id:'chat:a',value:chat,rev:0});
 assert.throws(()=>run('save',{id:'chat:a',value:chat,rev:0}),/scheda/);
 run('daily');run('daily');assert.equal(run('space').backups.length,1);
 t=run('protect',{pass}).token;
 const name=run('space').backups.find(x=>x.name.length>16).name;
 for(const f of [join(root,'lamadesk.sqlite'),join(root,'backup',name)]){
   const b=readFileSync(f);assert.ok(!b.includes(content));assert.ok(!b.includes(data))
 }
 run('lock');v.close();v=createVault(root);
 assert.equal(run('hello').locked,true);
 assert.throws(()=>run('list'),/bloccato/);
 assert.throws(()=>run('unlock',{pass:'wrong'}),/errata/);
 t=run('unlock',{pass}).token;
 assert.deepEqual(run('read',{id:'chat:a'}).item,chat);
 run('remove',{id:'chat:a'});assert.equal(run('read',{id:'file:one'}).item,null);
 assert.throws(()=>run('restore',{name,pass:'wrong'}),/errata/);
 assert.equal(run('restore',{name,pass}).count,2);
 const zip=(await run('export')).toString('base64');
 v.close();v=createVault(temp());t=run('protect',{pass:'nuovo archivio'}).token;
 await assert.rejects(run('import',{zip,pass:'wrong'}),/errata/);
 assert.equal((await run('import',{zip,pass})).count,2);
 assert.equal((await run('import',{zip,pass})).count,0);
 assert.equal(run('read',{id:'file:one'}).item.data,data);
 assert.deepEqual(run('read',{id:'chat:a'}).item,chat);
 console.log('SQLite, conflitti, cifratura, blocco e riapertura, backup, ZIP e ripristino con allegati OK');
}finally{v.close()}
const fixtures=JSON.parse(execFileSync('python',['-B','-c',String.raw`
import io, fitz, openpyxl, zipfile, json,base64
r={}
doc=fitz.open()
doc.new_page().insert_text((50,50),'LamaDesk')
r['pdf']=doc.tobytes()
b=openpyxl.Workbook()
b.active.append(['LamaDesk','2'])
out=io.BytesIO()
b.save(out)
r['xlsx']=out.getvalue()
for ext,key,text in [('docx','word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:t>LamaDesk</w:t></w:p></w:document>'),('zip','app.txt','LamaDesk')]:
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as f:f.writestr(key,text)
    r[ext]=out.getvalue()
r.update(csv=b'LamaDesk,1\nFoo,2',xml=b'<test>LamaDesk</test>',json=b'{"app":"LamaDesk"}')
print(json.dumps({k:base64.b64encode(v).decode() for k,v in r.items()}))`]));
for(const [kind,b64] of Object.entries(fixtures)){
 const res=JSON.parse(await helper('extract',Buffer.from(b64,'base64'),kind));
 assert.match(res.text,/LamaDesk/);
 if(['xlsx','csv'].includes(kind))assert.equal(res.tables[0][1][0][0],'LamaDesk');
 console.log(kind,'OK');
}
