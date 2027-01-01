import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {delimiter,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

const win=process.platform==='win32';
const tmp=fs.mkdtempSync(join(tmpdir(),'lama-git-')),source=join(tmp,'origine'),clone=join(tmp,'clone parziale'),marker=join(tmp,'fetch-eseguito');
const git=(cwd,...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-c','core.hooksPath=','-c','core.autocrlf=false',...args],{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']}).toString().trim();
const fetched=()=>fs.existsSync(marker);

// Git before 2.45 rejects --no-lazy-fetch and ignores GIT_NO_LAZY_FETCH.
// Reproduce both behaviours around the installed Git, whatever its version, and
// require the variable so that newer versions keep the protection.
function oldGit(){
  const real=process.env.PATH.split(delimiter).map(dir=>join(dir,'git')).find(file=>fs.existsSync(file)),bin=join(tmp,'bin');
  assert.ok(real,'Git non trovato nel PATH');
  fs.mkdirSync(bin);
  fs.writeFileSync(join(bin,'git'),`#!/bin/sh
for arg; do
  if [ "$arg" = --no-lazy-fetch ]; then echo "unknown option: $arg" >&2; exit 129; fi
done
if [ "$GIT_NO_LAZY_FETCH" != 1 ]; then echo 'GIT_NO_LAZY_FETCH assente' >&2; exit 128; fi
unset GIT_NO_LAZY_FETCH
exec '${real.replaceAll("'","'\\''")}' "$@"
`,{mode:0o755});
  process.env.PATH=bin+delimiter+process.env.PATH;
  assert.throws(()=>git(tmp,'--no-lazy-fetch','--version'),/unknown option/);
}
async function verify(label,query){
  // workspace.mjs reads PATH when it loads, so every Git needs its own module instance.
  const {createWorkspace}=await import('./workspace.mjs'+query);
  const work=createWorkspace(),run=d=>work(d,{guard(){}},'token');
  const repo=await run({op:'open',root:source});
  assert.deepEqual(repo.files,['main.js']);
  assert.deepEqual(repo.changes,[{file:'main.js',state:'M'}]);
  const diff=await run({op:'diff',id:repo.id,file:'main.js',branch:repo.branch});
  assert.equal(diff.before,'const demo = 1;\n');assert.equal(diff.after,'const demo = 2;\n');

  // The committed blob is missing here: Git would run the remote command to download it.
  const partial=await run({op:'open',root:clone});
  assert.deepEqual(partial.files,['main.js']);
  await assert.rejects(run({op:'diff',id:partial.id,file:'main.js',branch:partial.branch}),e=>e.status>0);
  assert.ok(!fetched(),label+': Workspace Dev ha scaricato oggetti dal remoto');
  console.log(label+' · apertura, confronto e blocco dei download OK');
}
fs.mkdirSync(source);
git(source,'init','-q');git(source,'config','uploadpack.allowFilter','true');
fs.writeFileSync(join(source,'main.js'),'const demo = 1;\n');
git(source,'add','.');git(source,'commit','-qm','base');
git(tmp,'clone','-q','--filter=blob:none','--no-checkout',pathToFileURL(source).href,clone);
git(clone,'config','remote.origin.uploadpack',`echo 1 > '${marker.replaceAll('\\','/')}'; git upload-pack`);
for(const root of [source,clone])fs.writeFileSync(join(root,'main.js'),'const demo = 2;\n');

// Without protections the same read must reach the remote, or the checks below prove nothing.
const control=join(tmp,'controllo');
fs.cpSync(clone,control,{recursive:true});
assert.equal(git(control,'cat-file','blob','HEAD:main.js'),'const demo = 1;');
assert.ok(fetched());fs.unlinkSync(marker);

await verify(git(tmp,'--version'),'');
if(win)console.log('Simulazione di Git precedente alla 2.45 non disponibile su Windows.');
else{oldGit();await verify('Git senza --no-lazy-fetch','?old-git')}
