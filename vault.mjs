import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import os from 'node:os';

export const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
export function helper(mode,buffer,ext=''){
  return new Promise((ok,no)=>{
    const p=spawn('python',['-B',fileURLToPath(new URL('./documents.py',import.meta.url)),mode,ext],{windowsHide:true,env:{...process.env,PYTHONUTF8:'1'}});
    const chunks=[];let size=0,errors='';
    const timer=setTimeout(()=>p.kill(),45000);
    p.stdout.on('data',d=>{size+=d.length;if(size>256*1024*1024)p.kill();else chunks.push(d)});
    p.stderr.on('data',d=>errors+=d.toString());
    p.once('error',()=>no(Object.assign(Error('Python 3 non disponibile.'),{status:422})));
    p.on('close',code=>{clearTimeout(timer);if(code===0)ok(Buffer.concat(chunks));else no(Object.assign(Error(errors.slice(-300)||'Operazione oltre i limiti di tempo o spazio.'),{status:422}))});
    p.stdin.on('error',()=>{});p.stdin.end(buffer);
  })
}
const derive=(pass,salt)=>scryptSync(pass,Buffer.from(salt,'hex'),32,{N:65536,r:8,p:1,maxmem:128*1024*1024});
function seal(obj,key,id){
  const s=JSON.stringify(obj);
  if(!key)return s;
  const nonce=randomBytes(12),c=createCipheriv('aes-256-gcm',key,nonce);
  c.setAAD(Buffer.from(id));
  return Buffer.concat([nonce,c.update(s,'utf8'),c.final(),c.getAuthTag()]).toString('base64');
}
function unseal(s,key,id){
  if(!key)return JSON.parse(s);
  const bytes=Buffer.from(s,'base64'),c=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  c.setAAD(Buffer.from(id));c.setAuthTag(bytes.subarray(-16));
  return JSON.parse(Buffer.concat([c.update(bytes.subarray(12,-16)),c.final()]).toString())
}
const valid=id=>/^(chat|file|prefs|profile|doc|agent|score|project|command|memory|revision|workspace|marker):[a-zA-Z0-9_-]{1,100}$/.test(id);
function validate(id,v){
  if(!valid(id)||!v||typeof v!=='object'||Array.isArray(v)||id.split(':')[1]!==v.id)fail('Record non valido.');
  if(id.startsWith('chat:')&&(!Array.isArray(v.messages)||typeof v.title!=='string'||typeof v.model!=='string'||v.messages.some(m=>!['assistant','user'].includes(m.role)||typeof m.content!=='string')))fail('Chat non valida.');
  if(id.startsWith('file:')&&typeof v.data!=='string')fail('Allegato non valido.');
}
function check(pass,auth){
  if(!auth)return null;
  try{
    const k=derive(pass,auth.salt);
    if(unseal(auth.check,k,'check')==='LamaDesk')return k;
  }catch{}
  fail('Password errata o archivio non valido.',401);
}
const migrations=[
  db=>db.exec('CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, body TEXT)')
];
function migrate(db){
  db.exec('PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000');
  let version=Number(db.prepare('PRAGMA user_version').get()?.user_version)||0;
  if(version>migrations.length)fail('Archivio creato da una versione più recente di LamaDesk.');
  for(;version<migrations.length;version++){
    db.exec('BEGIN IMMEDIATE');
    try{
      migrations[version](db);
      db.exec('PRAGMA user_version = '+(version+1));
      db.exec('COMMIT');
    }catch(e){
      try{db.exec('ROLLBACK')}catch{}
      throw e;
    }
  }
}
export const vaultSchemaVersion=migrations.length;
export function createVault(folder){
  mkdirSync(folder,{recursive:true});
  const dir=join(folder,'backup');mkdirSync(dir,{recursive:true});
  const file=join(folder,'lamadesk.sqlite'),db=new DatabaseSync(file);
  migrate(db);
  const all=db.prepare('SELECT * FROM items'),get=db.prepare('SELECT body FROM items WHERE id=?'),put=db.prepare('INSERT OR REPLACE INTO items VALUES(?,?)'),del=db.prepare('DELETE FROM items WHERE id=?');
  let auth=JSON.parse(db.prepare('SELECT body FROM config WHERE id=1').get()?.body||'null'),key=null,token='',last=0;
  function transaction(fn){db.exec('BEGIN IMMEDIATE');try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
  const list=()=>readdirSync(dir).filter(x=>/^\d{4}-\d\d-\d\d(-\d+)?\.lama$/.test(x)).sort().reverse();
  function snapshot(){return Buffer.from(JSON.stringify({version:4,auth,items:all.all()}))}
  function backup(force=false){
    if(!get.get('prefs:main')&&!db.prepare('SELECT 1 FROM items LIMIT 1').get())return;
    const day=new Date().toLocaleDateString('sv-SE'),dest=join(dir,day+(force?'-'+Date.now():'')+'.lama');
    if(!force&&existsSync(dest))return;
    writeFileSync(dest+'.tmp',snapshot());renameSync(dest+'.tmp',dest);
  }
  function guard(t){
    if(auth&&(!token||t!==token||Date.now()-last>30*60*1000))fail('Archivio bloccato. Riapri e inserisci la password.',401);
    last=Date.now();
  }
  const read=id=>{const row=get.get(id);return row?unseal(row.body,key,id):null};
  function rows(){return db.prepare("SELECT * FROM items WHERE id NOT LIKE 'file:%' AND id NOT LIKE 'revision:%'").all().map(row=>[row.id,unseal(row.body,key,row.id)])}
  function restore(buf,pass,replace){
    let pkg;
    try{pkg=JSON.parse(buf)}catch{fail('Backup non leggibile.')}
    if(pkg?.version!==4||!Array.isArray(pkg.items))fail('Formato non compatibile.');
    const k=check(pass,pkg.auth);
    const batch=pkg.items.map(({id,body})=>{let v;try{v=unseal(body,k,id)}catch{fail('Archivio danneggiato.')}validate(id,v);return [id,v]});
    backup(true);
    let count=0;
    transaction(()=>{
      if(replace)db.exec('DELETE FROM items');
      for(const [id,v] of batch){
        if(!replace&&get.get(id))continue;
        put.run(id,seal(v,key,id));count++;
      }
    });
    return {count};
  }
  function run(d,t){
    if(d.op==='hello')return {protected:!!auth,locked:!!auth&&(!token||t!==token||Date.now()-last>1800000)};
    if(d.op==='unlock'){
      key=check(d.pass,auth);last=Date.now();token=randomBytes(32).toString('hex');return {token}
    }
    guard(t);
    if(d.op==='lock'){token='';key?.fill(0);key=null;return {}}
    if(d.op==='protect'){
      if(auth)check(d.old,auth);
      if(typeof d.pass!=='string'||d.pass.length<10)fail('Usa almeno 10 caratteri.');
      const salt=randomBytes(16).toString('hex'),next=derive(d.pass,salt);
      const cfg={salt,check:seal('LamaDesk',next,'check')};
      transaction(()=>{
        for(const {id,body} of all.all())put.run(id,seal(unseal(body,key,id),next,id));
        db.prepare('INSERT OR REPLACE INTO config VALUES(1,?)').run(JSON.stringify(cfg));
      });
      auth=cfg;key?.fill(0);key=next;token=randomBytes(32).toString('hex');backup(true);
      return {token}
    }
    if(d.op==='list')return {rows:rows()};
    if(d.op==='read'&&valid(d.id))return {item:read(d.id)};
    if(d.op==='save'){
      validate(d.id,d.value);
      if(d.newOnly&&get.get(d.id))return {exists:true};
      if(d.id.startsWith('chat:')&&d.rev!==undefined&&((read(d.id)?.rev||0)!==d.rev))fail('Chat modificata in un’altra scheda. Apri una copia per continuare.',409);
      put.run(d.id,seal(d.value,key,d.id));return {ok:true};
    }
    if(d.op==='unused'&&valid(d.id)&&d.id.startsWith('file:')){
      if(!JSON.stringify(rows()).includes(d.id.slice(5)))del.run(d.id);
      return {};
    }
    if(d.op==='remove'&&valid(d.id)){
      const removed=read(d.id);
      del.run(d.id);
      if(d.id.startsWith('chat:')||d.id.startsWith('doc:')){
        const refs=JSON.stringify(rows());
        const files=[removed?.file,...(removed?.files||[]),...(removed?.messages||[]).flatMap(m=>m.files||[])];
        for(const f of files)if(f?.id&&!refs.includes(f.id))del.run('file:'+f.id);
      }
      return {};
    }
    if(d.op==='space')return {bytes:statSync(file).size,backups:list().map(name=>({name,size:statSync(join(dir,name)).size})),total:os.totalmem(),free:os.freemem(),folder};
    if(d.op==='backup'){backup(true);return {}}
    if(d.op==='daily'){backup();return {}}
    if(d.op==='restore'&&list().includes(d.name))return restore(readFileSync(join(dir,d.name)),d.pass,true);
    if(d.op==='export')return helper('pack',snapshot());
    if(d.op==='import')return helper('unpack',Buffer.from(d.zip,'base64')).then(buf=>{guard(t);return restore(buf,d.pass,false)});
    fail('Operazione non disponibile.');
  }
  const timer=setInterval(()=>{try{backup()}catch{console.error('Verifica lo spazio per il backup locale.')}if(auth&&key&&Date.now()-last>1800000){key.fill(0);key=null;token=''}},60000);
  timer.unref();
  function revisions(root,t){
    guard(t);
    const list=[];
    for(const {id,body} of db.prepare("SELECT * FROM items WHERE id LIKE 'revision:%' ORDER BY rowid DESC").iterate()){
      const x=unseal(body,key,id);
      if(x.root===root&&Array.isArray(x.files))list.push({id:x.id,at:x.at,state:x.state,undo:x.undo,files:x.files.map(f=>f.file)});
      if(list.length===60)break;
    }
    return list
  }
  return {run,guard,revisions,close(){clearInterval(timer);db.close()}};
}
