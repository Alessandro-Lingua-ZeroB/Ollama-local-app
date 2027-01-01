import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const filter=process.argv.find(x=>x.startsWith('--filter='))?.slice(9)||'';
const files=readdirSync(root).filter(name=>/^test-?[\w-]*\.mjs$/.test(name)&&name!=='test-studio.mjs'&&name.includes(filter)).sort((a,b)=>a==='test.mjs'?-1:b==='test.mjs'?1:a.localeCompare(b));
const timeout=Number(process.env.LAMADESK_TEST_TIMEOUT_MS)||300000;
let failed=0;
for(const file of files){
  const started=Date.now();
  const result=await new Promise(resolve=>{
    const child=spawn(process.execPath,[file],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let output='',timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;child.kill()},timeout);
    child.stdout.on('data',chunk=>output+=chunk);
    child.stderr.on('data',chunk=>output+=chunk);
    child.once('error',error=>{clearTimeout(timer);resolve({code:1,output:String(error)})});
    child.once('close',code=>{clearTimeout(timer);resolve({code:timedOut?124:code,output,timedOut})});
  });
  const ms=Date.now()-started,ok=result.code===0;
  if(!ok)failed++;
  const last=result.output.trim().split(/\r?\n/).filter(Boolean).at(-1)||'';
  console.log((ok?'PASS':'FAIL')+'  '+file.padEnd(24)+String(ms).padStart(6)+' ms'+(ok&&last?'  '+last.slice(0,110):''));
  if(!ok){
    if(result.timedOut)console.log('      tempo massimo superato ('+timeout+' ms)');
    console.log(result.output.split(/\r?\n/).slice(-40).map(line=>'      '+line).join('\n'));
  }
}
console.log('\n'+(files.length-failed)+'/'+files.length+' file di test completati'+(failed?' · '+failed+' falliti':''));
process.exit(failed?1:0);
