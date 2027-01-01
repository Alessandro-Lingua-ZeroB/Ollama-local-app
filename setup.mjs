// Find Ollama on disk without running it. The paths come from docs.ollama.com
// (windows, macos, linux), ollama.com/install.sh and the Homebrew formula.
import {statSync,realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {win32,posix} from 'node:path';

const stat=p=>{try{return statSync(p)}catch{return null}};
const isFile=p=>!!stat(p)?.isFile();
const isFolder=p=>!!stat(p)?.isDirectory();
const realPath=p=>{try{return realpathSync(p)}catch{return p}};

// launcher tells the guide how this copy starts: app, brew, systemd or cli.
export function locateOllama({platform=process.platform,env=process.env,home=homedir(),file=isFile,folder=isFolder,real=realPath}={}){
  const path=platform==='win32'?win32:posix;
  const search=(env.PATH??env.Path??'').split(path.delimiter).map(p=>p.replace(/^"(.*)"$/,'$1')).filter(p=>path.isAbsolute(p));
  const first=(folders,name)=>folders.map(p=>path.join(p,name)).find(p=>file(p));
  const result=(found,launcher)=>({platform,installed:!!found,path:found||'',launcher:found?launcher:''});
  if(platform==='win32'){
    const standard=[env.LOCALAPPDATA,path.join(home,'AppData','Local')].filter(Boolean).map(p=>path.join(p,'Programs','Ollama'));
    const installed=first(standard,'ollama.exe');
    if(installed)return result(installed,'app');
    const found=first(search,'ollama.exe');
    // OllamaSetup.exe can use another folder. The standalone zip has no tray app.
    return result(found,found&&file(path.join(path.dirname(found),'ollama app.exe'))?'app':'cli');
  }
  if(platform==='darwin'){
    const bundle=first(['/Applications',path.join(home,'Applications')],'Ollama.app/Contents/Resources/ollama');
    if(bundle)return result(bundle,'app');
  }
  // A desktop launcher may start with a PATH that lacks these folders.
  const found=first([...search,'/usr/local/bin',...(platform==='darwin'?['/opt/homebrew/bin']:['/usr/bin','/bin'])],'ollama');
  if(!found)return result('');
  const target=real(found);
  if(target.includes('.app/Contents/'))return result(found,'app');
  if(target.includes('/Cellar/'))return result(found,'brew');
  const unit=['/etc/systemd/system','/usr/lib/systemd/system','/lib/systemd/system'].some(p=>file(p+'/ollama.service'));
  return result(found,platform==='linux'&&unit&&folder('/run/systemd/system')?'systemd':'cli');
}
