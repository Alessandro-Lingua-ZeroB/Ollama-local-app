import {spawnSync} from 'node:child_process';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const top=readdirSync(root).filter(f=>/\.(?:mjs|js)$/.test(f));
const publicFiles=readdirSync(join(root,'public')).filter(f=>f.endsWith('.js')).map(f=>join('public',f));
const scripts=readdirSync(join(root,'scripts')).filter(f=>f.endsWith('.mjs')).map(f=>join('scripts',f));
const tests=readdirSync(root).filter(f=>/^test-?[\w-]*\.mjs$/.test(f));
const files=[...top,...publicFiles,...scripts,...tests];
let failed=0;
for(const file of files){
  const check=spawnSync(process.execPath,['--check',file],{cwd:root,encoding:'utf8',windowsHide:true});
  if(check.status!==0){
    failed++;
    console.error('ERRORE di sintassi: '+file+'\n'+(check.stderr||check.stdout||'').trim());
  }
}
const html=readFileSync(join(root,'public','index.html'),'utf8');
for(const [,ref] of html.matchAll(/(?:src|href)="\/([\w.-]+\.(?:js|css|svg|webmanifest))"/g)){
  if(!existsSync(join(root,'public',ref))){
    failed++;
    console.error('Risorsa mancante in public/: '+ref);
  }
}
const serverSource=readFileSync(join(root,'server.mjs'),'utf8');
const served=[...serverSource.matchAll(/'\/([\w.-]*)':\['([\w.-]+)','([^']+)'\]/g)];
for(const [,url,file] of served){
  if(!existsSync(join(root,'public',file))){
    failed++;
    console.error('File servito mancante in public/: '+url+' -> '+file);
  }
}
let imports=0;
for(const file of publicFiles){
  const source=readFileSync(join(root,file),'utf8');
  for(const [,ref] of source.matchAll(/(?:from\s*|import\s*)['"]\.\/([\w.-]+\.js)['"]/g)){
    imports++;
    if(!existsSync(join(root,'public',ref))){
      failed++;
      console.error('Import non risolto in '+file+': ./'+ref);
    }
  }
}
const python=spawnSync('python',['-B','-c',"import ast,pathlib; ast.parse(pathlib.Path('documents.py').read_text(encoding='utf-8'))"],{cwd:root,encoding:'utf8',windowsHide:true});
if(python.error){
  console.log('Python non disponibile: controllo di documents.py saltato');
}else if(python.status!==0){
  failed++;
  console.error('ERRORE di sintassi: documents.py\n'+(python.stderr||'').trim());
}
console.log(files.length+' file JavaScript verificati, '+((html.match(/(?:src|href)="\//g)||[]).length)+' risorse HTML, '+served.length+' file serviti e '+imports+' import controllati'+(failed?' · '+failed+' errori':' · OK'));
process.exit(failed?1:0);
