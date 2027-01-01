import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {fail} from './vault.mjs';
import {identifiers,rankChunk} from './public/agent.js';
import {reviewLimit} from './public/git-review.js';

const win=process.platform==='win32';
const hash=v=>createHash('sha256').update(v).digest('hex');
const maxFile=512*1024;
const banned=/^(?:\.|node_modules$|target$|dist$|bin$|obj$|build$|coverage$|vendor$|out$|__pycache__$|venv$|secrets?$|credentials?$|private$|keys?$|logs?$|generated$|con$|prn$|aux$|nul$|com\d$|lpt\d$)/i;
const hidden=/(?:^|[_.-])(?:env|secrets?|tokens?|credentials?|passwords?|passwd|id_rsa|auth|keystore|private[-_]?key|service[-_]?account|settings\.xml|users?\.properties|local\.properties)(?:[_.-]|$)/i;
const supported=/\.(?:java|kt|kts|groovy|gradle|xml|jrxml|jsp|sql|pls|pks|pkb|properties|ts|mts|cts|js|mjs|cjs|tsx|jsx|vue|svelte|astro|dart|html?|css|scss|less|json|jsonc|yaml|yml|toml|md|mdx|txt|rst|py|rb|php|rs|go|cs|csproj|sln|fs|fsx|cpp|cc|cxx|c|h|hpp|hh|swift|sh|bash|zsh|ps1|scala|sc|lua|graphql|gql|proto|csv|tsv|zig|ex|exs|erl|hrl|clj|cljs|cljc|edn|hs|lhs|ml|mli|tf|tfvars|hcl|ipynb|sol|asm|s|v|sv|vhd|vhdl|nim|r|pl|pm|el|lisp|scm|prisma|cmake|dockerfile|mk|m|ini)$|^(?:Dockerfile|Containerfile|Makefile|Justfile|Rakefile|Gemfile|Procfile|CMakeLists\.txt|Taskfile(?:\.ya?ml)?|Jenkinsfile|Vagrantfile)$/i;
const secret=/(?:-----BEGIN [\w ]*PRIVATE KEY|(?:gh[pousr]_|github_pat_|sk-[A-Za-z0-9_-]{8}|AKIA|AIza)[\w-]{12,}|(?:password|passwd|secret|access[_-]?token|api[_-]?key|authorization|client[_-]?secret|auth[_-]?token)["']?\s*[:=]\s*["']?(?!\s|\$\{|process\.env|System\.getenv)[^\s"'<>;,]{4,}|:\/\/[^/\s:]+:[^/\s@]+@|<(?:password|secret|apiKey)>[^<]{2,})/i;
const clean=s=>s.split('\n').map(l=>secret.test(l)?'[dato sensibile escluso]':l).join('\n');
export function allowed(file){
  if(typeof file!=='string'||file.length>400||/[\\:*?"<>|\x00-\x1f~]/.test(file))return false;
  const parts=file.split('/');
  return parts.every(p=>p&&p.trim()===p&&!p.endsWith('.')&&!banned.test(p)&&!hidden.test(p)&&!banned.test(p.split('.')[0]))&&supported.test(parts.at(-1))&&!/(\.min\.|lock\.json$|\.lock$)/i.test(file);
}
function locate(root,file,create=false){
  if(!allowed(file))fail('Percorso escluso o formato non supportato.');
  let p=root;
  if(fs.realpathSync.native(p)!==root)fail('Radice modificata. Riapri la repo.',409);
  for(const name of file.split('/')){
    p=path.join(p,name);
    const st=fs.lstatSync(p,{throwIfNoEntry:false});
    if(!st){if(create)continue;fail('File non disponibile. Aggiorna la repo.',409)}
    if(st.isSymbolicLink()||fs.realpathSync.native(p)!==p)fail('Percorso collegato o ambiguo.');
    if(p===path.join(root,file)){
      if(!st.isFile()||st.nlink!==1||st.size>maxFile)fail('File escluso, collegato o oltre 512 KiB.');
    }else if(!st.isDirectory()||fs.existsSync(path.join(p,'.git')))fail('Sottorepository o percorso non valido.');
  }
  return p;
}
function decode(b){
  if(b.length>maxFile||b.includes(0))fail('File binario o troppo grande.');
  const s=b.toString('utf8');
  if(!Buffer.from(s).equals(b)||secret.test(s))fail('Contenuto sensibile o codifica diversa da UTF-8. File escluso.');
  return s
}
function read(root,file){
  const p=locate(root,file),b=fs.readFileSync(p);
  return {file,text:decode(b),hash:hash(b)}
}
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(?:path|pathext|systemroot|windir|comspec|temp|tmp|home|userprofile|localappdata|appdata|programfiles(?:\(x86\))?|java_home|maven_home|gradle_home|dotnet_root|lang|systemdrive|number_of_processors)$/i.test(k)));
const gitExe=win?[path.join(process.env.ProgramFiles||'C:\\Program Files','Git','cmd','git.exe'),path.join(process.env.LOCALAPPDATA||'','Programs','Git','cmd','git.exe')].find(x=>fs.existsSync(x)):'git';
function git(root,args,input,ok=[0]){
  if(!gitExe)fail('Installa Git per Windows per aprire il progetto.');
  // Git before 2.45 exits on --no-lazy-fetch but ignores the equivalent variable.
  // There, GIT_ALLOW_PROTOCOL='' still blocks fetches of missing partial clone objects.
  const r=spawnSync(gitExe,['--no-pager','--no-optional-locks','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','core.hooksPath=','-c','core.quotepath=false',...args],{cwd:root,windowsHide:true,env:{...env,GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_LITERAL_PATHSPECS:args[0]==='ls-tree'?'1':'0'},maxBuffer:12*1024*1024,input,timeout:30000});
  if(r.error?.code==='ETIMEDOUT')fail('Git non ha risposto entro 30 secondi. Attendi che il PC sia meno occupato e riprova.',504);
  if(r.error?.code==='ENOBUFS')fail('Risposta di Git oltre 12 MiB. Riduci il numero di file o le dimensioni della modifica.',413);
  if(!ok.includes(r.status))fail('Git non riesce a leggere il progetto. Verifica radice, permessi e dimensione.');
  return r.stdout
}
function ignored(root,list){
  if(!list.length)return new Set();
  return new Set(git(root,['check-ignore','--no-index','-z','--stdin'],list.join('\0')+'\0',[0,1]).toString().split('\0').filter(Boolean))
}
const split=b=>b.toString().split('\0').filter(Boolean);
async function pickFolder(signal){
  if(!win)fail('Incolla il percorso della cartella.');
  // A mapped, topmost owner keeps the Windows folder dialog above the browser.
  const title='LamaDesk - Seleziona la cartella Git';
  const tkinter=`
import sys, tkinter as tk
from tkinter import filedialog
owner = tk.Tk()
owner.title('${title}')
owner.geometry('1x1+%d+%d' % (owner.winfo_screenwidth()//2, owner.winfo_screenheight()//2))
owner.attributes('-alpha', 0, '-topmost', True)
owner.update()
try:
    folder = filedialog.askdirectory(parent=owner, title=owner.title(), mustexist=True)
    if folder:
        sys.stdout.write(folder)
finally:
    owner.destroy()
`;
  const forms=`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$owner=New-Object Windows.Forms.Form
$owner.Text='${title}'
$owner.ShowInTaskbar=$true
$owner.Opacity=0
$owner.TopMost=$true
$owner.StartPosition='CenterScreen'
$f=New-Object Windows.Forms.FolderBrowserDialog
try {
  $owner.Show()
  $owner.Activate()
  $f.Description=$owner.Text
  $f.ShowNewFolderButton=$false
  if ($f.ShowDialog($owner) -eq 'OK') { [Console]::Write($f.SelectedPath) }
} finally { $f.Dispose(); $owner.Dispose() }
`;
  const timeout=AbortSignal.timeout(120000);
  const stop=AbortSignal.any([signal,timeout]);
  const attempt=(exe,args)=>new Promise((resolve,reject)=>{
    const child=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','ignore'],signal:stop});
    let result='';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>result+=chunk);
    child.once('error',reject);
    child.once('close',code=>code===0?resolve(result):reject(Error('Selettore non disponibile')));
  });
  const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  try{
    const selected=await attempt('python',['-I','-X','utf8','-c',tkinter]).catch(err=>{
      if(stop.aborted)throw err;
      return attempt(shell,['-NoProfile','-NonInteractive','-STA','-Command',forms]);
    });
    const folder=selected.replace(/^\uFEFF/,'').trim();
    return {root:folder?path.normalize(folder):''};
  }catch{
    if(timeout.aborted)fail('Tempo di selezione scaduto. Riprova o incolla il percorso.',408);
    fail('Impossibile aprire la finestra di Windows. Incolla il percorso della cartella Git.',422);
  }
}
function currentBranch(root,head){
  return git(root,['symbolic-ref','-q','--short','HEAD'],undefined,[0,1]).toString().trim()||
    (head??git(root,['rev-parse','--verify','-q','HEAD'],undefined,[0,1]).toString().trim()).slice(0,9);
}
function checkedBranch(r,expected=r.branch){
  const branch=currentBranch(r.root);
  if(branch!==r.branch||branch!==expected)fail('Ramo Git cambiato. Aggiorna la repo e verifica di nuovo l’operazione.',409);
  return branch;
}
const headOf=root=>git(root,['rev-parse','--verify','-q','HEAD'],undefined,[0,1]).toString().trim();
function inventory(r){
  const root=r.root;
  // Git can traverse directory junctions on Windows. Validate each path component
  // against links and nested repositories before exposing names to the client.
  const dirs=new Map();
  function safe(file){
    const parts=file.split('/');
    let p=root;
    for(let i=0;i<parts.length;i++){
      p=path.join(p,parts[i]);
      if(i===parts.length-1){
        const st=fs.lstatSync(p,{throwIfNoEntry:false});
        // Missing tracked files stay listed so Git can report them as deleted.
        if(!st)return true;
        return st.isFile()&&!st.isSymbolicLink()&&fs.realpathSync.native(p)===p;
      }
      if(dirs.has(p)){if(!dirs.get(p))return false;continue}
      const st=fs.lstatSync(p,{throwIfNoEntry:false});
      // A missing directory means all tracked files below it were deleted.
      if(!st){dirs.set(p,true);continue}
      const ok=st.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync.native(p)===p&&!fs.existsSync(path.join(p,'.git'));
      dirs.set(p,ok);
      if(!ok)return false;
    }
    return true;
  }
  const names=[...new Set(split(git(root,['ls-files','-coz','--exclude-standard'])).filter(allowed).filter(safe))].sort();
  const skip=ignored(root,names);
  r.files=names.filter(f=>!skip.has(f)).slice(0,12000);
  r.allowed=new Set(r.files);
  const changes=new Map();
  for(const l of split(git(root,['ls-files','-tmzd','--deduplicate']))){
    const f=l.slice(2);if(r.allowed.has(f)&&changes.get(f)!=='D')changes.set(f,l[0]==='R'?'D':'M');
  }
  const head=headOf(root);
  const staged=head?split(git(root,['diff-index','--cached','--name-status','--no-renames','-z',head,'--'])):[];
  const excluded=ignored(root,staged.filter((f,i)=>i%2&&allowed(f)&&!r.allowed.has(f)));
  for(let i=0;i<staged.length;i+=2){
    const state=staged[i],file=staged[i+1];
    if(!allowed(file)||excluded.has(file)||(!r.allowed.has(file)&&state!=='D'))continue;
    if(state==='A'&&changes.get(file)==='D')changes.delete(file);
    else if(changes.get(file)!=='D')changes.set(file,state==='A'||state==='D'?state:'M');
  }
  if(head){
    for(const f of split(git(root,['ls-files','-oz','--exclude-standard'])))if(r.allowed.has(f))changes.set(f,changes.get(f)==='D'?'M':'A');
  }else{
    for(const f of r.files)if(changes.get(f)!=='D')changes.set(f,'A');else changes.delete(f);
  }
  r.files=r.files.filter(f=>changes.get(f)!=='D');
  r.head=head;r.changes=changes;
  const branch=r.branch=currentBranch(root,head);
  return {id:r.id,name:path.basename(root),root,branch,head,files:r.files,limited:names.length>12000,changes:[...changes].map(([file,state])=>({file,state})),tests:testList(r).map(([id,label])=>({id,label}))}
}
// The index can contain a third version. Compare the working tree directly to the pinned commit.
function gitChanges(r,{files,branch,head,hashes}){
  if(!Array.isArray(files)||!files.length||files.length>reviewLimit||new Set(files).size!==files.length||
    files.some(file=>!r.changes.has(file))||ignored(r.root,files).size)fail('Selezione Git non valida o esclusa. Aggiorna la repo.');
  checkedBranch(r,branch);
  if(r.head!==headOf(r.root)||head!==r.head)fail('HEAD è cambiato. Aggiorna la repo e ripeti la revisione.',409);
  if(hashes!==undefined&&(!Array.isArray(hashes)||hashes.length!==files.length))fail('Revisione non valida.');
  const entries=new Map();
  if(!hashes&&head)for(const line of split(git(r.root,['ls-tree','-lz',head,'--',...files]))){
    const [meta,file]=line.split('\t'),[mode,type,oid,size]=meta.split(/\s+/);
    if(!/^100(?:644|755)$/.test(mode)||type!=='blob'||!(Number(size)<=maxFile))fail('Versione Git esclusa o troppo grande per '+file);
    entries.set(file,oid);
  }
  const result=files.map((file,i)=>{
    try{
      const disk=fs.existsSync(locate(r.root,file,true))?read(r.root,file):null;
      const hash=disk?.hash??null;
      if((!disk)!==(r.changes.get(file)==='D')||hashes&&hashes[i]!==hash)fail('File cambiato. Aggiorna la repo e ripeti la revisione.',409);
      if(hashes)return;
      const oid=entries.get(file);
      const before=oid?decode(git(r.root,['cat-file','blob',oid])):'';
      return {file,before,after:disk?.text??'',hash};
    }catch(e){if(e.status)fail(file+' · '+e.message,e.status);throw e}
  });
  return hashes?{valid:true}:result
}
function dependencies(r){
  const manifests=r.files.filter(f=>/(^|\/)(pom.xml|package.json|build.gradle(?:\.kts)?|settings.gradle(?:\.kts)?|requirements.txt|pyproject.toml|[^/]+\.csproj)$/.test(f));
  return manifests.slice(0,80).map(file=>{
    const deps=[];
    try{
      const s=read(r.root,file).text;
      if(file.endsWith('package.json')){
        const j=JSON.parse(s);
        for(const k of ['dependencies','devDependencies','peerDependencies'])for(const [n,v] of Object.entries(j[k]||{}))deps.push(n+' '+v+' · '+k)
      }else if(file.endsWith('pom.xml')){
        for(const [block] of s.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<(?:dependency|parent)>[\s\S]*?<\/(?:dependency|parent)>/g)){
          const tag=k=>block.match(new RegExp('<'+k+'>([^<]+)</'+k+'>'))?.[1]?.trim();
          if(tag('artifactId'))deps.push([tag('groupId'),tag('artifactId'),tag('version')||'gestita',tag('scope')].filter(Boolean).join(':'))
        }
      }else if(file.endsWith('.csproj')){
        for(const m of s.matchAll(/<PackageReference\s+Include="([^"]+)"[^>]*>/g))deps.push(m[1]+' '+(m[0].match(/Version="([^"]+)"/)?.[1]||''))
      }else deps.push(...s.split('\n').filter(l=>/requirements/.test(file)?/^\w/.test(l):/implementation|classpath|api\s*[( ]|compile|runtime|testImplementation|dependencies|==|>=|project\(/i.test(l)).map(l=>l.trim().slice(0,250)))
    }catch{return {file,deps:[],skipped:true}}
    return {file,deps:deps.slice(0,250)}
  })
}
function chunks(r,query,start=0,onePerFile=false){
  const terms=identifiers(query);
  if(query.trim()&&!terms.length)return {rows:[],next:null,skipped:0};
  let bytes=0,i=start,skipped=0,rows=[];
  for(;i<r.files.length&&i<start+450&&bytes<5e6&&rows.length<4500;i++){
    const file=r.files[i];let src;
    try{src=read(r.root,file)}catch{skipped++;continue}
    bytes+=src.text.length;
    const lines=src.text.split('\n');
    for(let n=0;n<lines.length;){
      const line=n+1;let text='';
      while(n<lines.length&&text.length<1150)text+=lines[n++].slice(0,1500)+'\n';
      if(!text.trim())continue;
      const {score,relativeLine}=rankChunk(file,text,terms);
      if(!terms.length||score)rows.push({file,line:line+relativeLine,start:line,text,score,hash:src.hash});
      if(rows.length>=4500)break
    }
  }
  if(terms.length){
    rows.sort((a,b)=>b.score-a.score);
    if(onePerFile){
      const seen=new Set();
      rows=rows.filter(x=>!seen.has(x.file)&&seen.add(x.file));
    }
    rows=rows.slice(0,18);
  }
  return {rows,next:i<r.files.length?i:null,skipped}
}

function executable(name){
  if(name==='node')return process.execPath;
  for(const dir of (process.env.PATH||'').split(path.delimiter)){
    if(!path.isAbsolute(dir)||dir.startsWith('\\\\'))continue;
    for(const suffix of win?['.exe','.cmd','.bat']:['']){
      const p=path.join(dir,name+suffix);
      if(fs.existsSync(p)&&fs.statSync(p).isFile())return p
    }
  }
}
export function testList(r){
  const out=[],has=f=>r.allowed.has(f),any=re=>r.files.some(f=>re.test(f));
  function add(name,args,id=name,label=name+' '+args.join(' ')){
    if(out.some(x=>x[0]===id))return;
    const exe=executable(name);
    if(!exe)return;
    if(win&&/\.(cmd|bat)$/i.test(exe)){
      if(/[%&|<>"!^]/.test(exe))return;
      out.push([id,label,path.join(process.env.SystemRoot,'System32','cmd.exe'),['/d','/s','/c','""'+exe+'" '+args.join(' ')+'"'],true]);
    }else out.push([id,label,exe,args,false])
  }
  if(any(/\.[mc]?js$/))add('node',['--test']);
  if(has('package.json'))add('npm',['--offline','test']);
  if(has('pom.xml'))add('mvn',['-o','test']);
  if(has('build.gradle')||has('build.gradle.kts'))add('gradle',['--offline','test']);
  if(any(/\.py$/)){
    add('python',['-B','-m','unittest','discover']);
    add('pytest',['-q']);
  }
  if(any(/\.(?:csproj|sln)$/))add('dotnet',['test','--no-restore']);
  if(has('go.mod'))add('go',['test','./...']);
  if(has('Cargo.toml'))add('cargo',['test','--offline']);
  if(has('Package.swift'))add('swift',['test']);
  if(has('mix.exs'))add('mix',['test']);
  if(has('deno.json')||has('deno.jsonc'))add('deno',['test']);
  if(any(/\.php$/))add('phpunit',[]);
  return out
}
function runTest(r,command,signal){
  if(r.running)fail('Test già in corso.');
  const [,label,exe,args,raw]=command;
  return new Promise((ok,no)=>{
    const start=Date.now();
    const child=spawn(exe,args,{cwd:r.root,env:{...env,CI:'true',npm_config_offline:'true',DOTNET_CLI_TELEMETRY_OPTOUT:'1',GIT_TERMINAL_PROMPT:'0'},windowsHide:true,windowsVerbatimArguments:raw,detached:!win,stdio:['ignore','pipe','pipe']});
    r.running=true;
    let output='',stopped=false;
    const stop=()=>{
      if(stopped||!child.pid||child.exitCode!==null)return;
      stopped=true;
      if(win)spawnSync(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/T','/F','/PID',String(child.pid)],{windowsHide:true,timeout:5000});
      else try{process.kill(-child.pid,'SIGKILL')}catch{}
    };
    const timer=setTimeout(stop,120000);
    signal?.addEventListener('abort',stop,{once:true});
    const cleanup=()=>{clearTimeout(timer);r.running=false;signal?.removeEventListener('abort',stop)};
    for(const stream of [child.stdout,child.stderr]){stream.setEncoding('utf8');stream.on('data',s=>output=(output+s).slice(-60000))}
    child.once('error',()=>{cleanup();no(Object.assign(Error('Impossibile avviare i test.'),{status:422}))});
    child.once('close',code=>{cleanup();ok({label,code,stopped,ms:Date.now()-start,output:clean(output)})})
  })
}
function values(r,list,undo=false){
  if(!Array.isArray(list)||!list.length||list.length>12)fail('Seleziona da 1 a 12 file.');
  const paths=list.map(x=>x.file);
  if(!paths.every(allowed)||new Set(paths.map(p=>p.toLowerCase())).size!==paths.length||ignored(r.root,paths).size)fail('Percorso escluso, ignorato o duplicato.');
  return list.map(x=>{
    const file=x.file,p=locate(r.root,file,true),prev=fs.existsSync(p)?read(r.root,file):null;
    if((prev?.hash??null)!==x.hash)fail('File cambiato sul disco. Aggiorna prima di continuare: '+file,409);
    if(!undo&&!prev&&r.allowed.has(file))fail('File eliminato esternamente. Aggiorna la repo.',409);
    let next=x.text;
    if(typeof next==='string'){
      decode(Buffer.from(next));
      if(!undo&&prev){
        const crlf=prev.text.includes('\r\n');
        next=next.replace(/\r?\n/g,crlf?'\r\n':'\n');
        if(prev.text.startsWith('\uFEFF')&&!next.startsWith('\uFEFF'))next='\uFEFF'+next;
      }
    }else if(!undo||next!==null||!prev)fail('Testo non valido.');
    return {file,before:prev?.text??null,after:next,hash:prev?.hash??null,afterHash:next===null?null:hash(Buffer.from(next))}
  }).filter(x=>x.hash!==x.afterHash)
}
function write(root,file,before,after){
  const p=locate(root,file,true);
  const old=fs.existsSync(p)?read(root,file).text:null;
  if(old!==before)fail('Conflitto su '+file,409);
  if(after===null){fs.unlinkSync(p);return}
  fs.mkdirSync(path.dirname(p),{recursive:true});
  locate(root,file,true);
  if(old===null){fs.writeFileSync(p,after,{flag:'wx',mode:0o600});return}
  const tmp=p+'.'+randomUUID()+'.tmp';
  try{
    fs.writeFileSync(tmp,after,{flag:'wx',mode:fs.statSync(p).mode});
    if(read(root,file).text!==before)fail('File cambiato.',409);
    fs.renameSync(tmp,p)
  }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function commit(r,files,vault,token,undo){
  const log={id:randomUUID(),root:r.root,at:Date.now(),files,undo:undo||'',state:'pending'};
  const save=()=>vault.run({op:'save',id:'revision:'+log.id,value:log},token);
  save();
  const written=[];
  try{
    for(const f of files){write(r.root,f.file,f.before,f.after);written.push(f)}
    log.state='ok';save()
  }catch(e){
    log.state='failed';
    for(const f of written.reverse())try{write(r.root,f.file,f.after,f.before)}catch{log.state='partial'}
    save();fail('Scrittura interrotta. '+(log.state==='partial'?'Verifica Git e cronologia. ':'Ripristino eseguito. ')+(e.status?e.message:''),409)
  }
  return {saved:files.length,id:log.id}
}
export const editSchema={type:'object',properties:{edits:{type:'array',minItems:1,maxItems:12,items:{type:'object',properties:{file:{type:'string'},before:{type:'string'},after:{type:'string'}},required:['file','before','after'],additionalProperties:false}}},required:['edits'],additionalProperties:false};
export function createWorkspace(){
  const sessions=new Map();
  let picking=false;
  return async function work(d,vault,token,signal){
    vault.guard(token);
    if(d.op==='pick'){
      if(picking)fail('Selezione già in corso.');
      picking=true;try{return await pickFolder(signal)}finally{picking=false}
    }
    if(d.op==='open'){
      let root=d.root;
      if(typeof root!=='string'||!path.isAbsolute(root)||win&&!/^[A-Za-z]:[\\/]/.test(root)||!fs.existsSync(root))fail('Incolla il percorso assoluto della cartella Git locale.');
      root=fs.realpathSync.native(root);
      if(root===path.parse(root).root||root===os.homedir()||!fs.existsSync(path.join(root,'.git'))||fs.lstatSync(path.join(root,'.git')).isSymbolicLink())fail('Seleziona la radice della repo che contiene .git.');
      if(git(root,['rev-parse','--is-inside-work-tree']).toString().trim()!=='true')fail('Repository Git non valida.');
      const r={root,id:randomUUID(),token};
      const result=inventory(r);
      if(sessions.size>=12)sessions.delete(sessions.keys().next().value);
      sessions.set(r.id,r);return result
    }
    const r=sessions.get(d.id);
    if(!r||r.token!==token)fail('Sessione scaduta. Riapri la repo.',403);
    if(d.op==='close'){sessions.delete(d.id);return {}}
    if(d.op==='refresh')return inventory(r);
    if(d.op==='file'){
      if(!r.allowed.has(d.file)||ignored(r.root,[d.file]).size)fail('File escluso.');
      return read(r.root,d.file)
    }
    if(d.op==='diff')return gitChanges(r,{files:[d.file],branch:d.branch,head:d.head??r.head})[0];
    if(d.op==='gitReview')return gitChanges(r,d);
    if(d.op==='deps'){inventory(r);return dependencies(r)}
    if(d.op==='search'){
      const offset=Number.isInteger(d.offset)&&d.offset>=0?d.offset:0;
      if(!offset){const skip=ignored(r.root,r.files);r.files=r.files.filter(f=>!skip.has(f));r.allowed=new Set(r.files)}
      return chunks(r,String(d.q||''),offset,d.onePerFile===true)
    }
    if(d.op==='history')return vault.revisions(r.root,token);
    if(d.op==='preview'||d.op==='undo'){
      const branch=checkedBranch(r,d.branch);
      let list=d.list;
      if(d.op==='undo'){
        const log=vault.run({op:'read',id:'revision:'+d.rev},token).item;
        if(!log||log.root!==r.root||!['ok','pending','partial'].includes(log.state))fail('Versione non disponibile.');
        list=log.files.map(x=>({file:x.file,text:x.before,hash:x.afterHash}))
      }
      const files=values(r,list,d.op==='undo');
      if(!files.length)fail('Nessuna variazione.');
      r.pending={key:randomUUID(),branch,files,undo:d.op==='undo'?d.rev:'',until:Date.now()+600000};
      return {key:r.pending.key,files}
    }
    if(d.op==='apply'){
      const p=r.pending;r.pending=null;
      if(!p||p.key!==d.key||p.until<Date.now()||d.confirm!==true||r.running)fail('Anteprima scaduta, test attivo o conferma assente.',409);
      checkedBranch(r,p.branch);
      let selected=p.files;
      if(d.files!==undefined){
        if(p.undo||!Array.isArray(d.files)||!d.files.length)fail('Selezione non valida.');
        selected=p.files.filter(x=>d.files.includes(x.file));
        if(selected.length!==d.files.length)fail('File non presente nel confronto o duplicato.');
      }
      const files=values(r,selected.map(x=>({file:x.file,hash:x.hash,text:x.after})),!!p.undo);
      return commit(r,files,vault,token,p.undo)
    }
    if(d.op==='prepareTest'){
      const command=testList(r).find(x=>x[0]===d.test);
      if(!command)fail('Test non disponibile.');
      const branch=checkedBranch(r,d.branch);
      r.test={key:randomUUID(),command,branch,until:Date.now()+90000};
      return {key:r.test.key,label:command[1],branch}
    }
    if(d.op==='test'){
      const t=r.test;r.test=null;
      if(!t||d.confirm!==true||t.key!==d.key||Date.now()>t.until)fail('Conferma scaduta o assente.',403);
      checkedBranch(r,t.branch);
      return runTest(r,t.command,signal)
    }
    fail('Operazione non disponibile.')
  }
}
