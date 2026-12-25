export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function highlight(s,lang){
  if(window.hljs?.getLanguage(lang)&&s.length<150000)return window.hljs.highlight(s,{language:lang,ignoreIllegals:true}).value;
  return esc(s).replace(/\b(const|import|var|function|let|class|static|private|public|int|void|new|if|else|true|false|return|null|from|select|where|by|order|update|join|and|create|insert|delete|def|print|for|while|try|catch|async|await)\b/gi,'<b class="keyword">$1</b>');
}
function inline(s){
  const parts=s.split(/(\x60[^\x60\n]+\x60|\$\$?[^$\n]+\$\$?)/g);
  return parts.map((p,i)=>{
    if(i%2&&p.startsWith('$')&&window.katex){
      try{return window.katex.renderToString(p.replace(/^\$+|\$+$/g,''),{throwOnError:false,displayMode:p.startsWith('$$'),trust:false,maxExpand:500,maxSize:20})}catch{}
    }
    if(i%2)return '<code>'+esc(p.slice(p.startsWith('$')?0:1,p.startsWith('$')?undefined:-1))+'</code>';
    return esc(p).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>').replace(/~~([^~\n]+)~~/g,'<s>$1</s>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }).join('')
}
export function format(s,plain=false){
  if(plain)return esc(s);
  return s.split('\x60\x60\x60').map((p,i)=>{
    if(i%2){
      const ix=p.indexOf('\n'),lang=ix<0?'':p.slice(0,ix).trim().slice(0,32),src=p.slice(ix+1);
      const diagram=lang==='mermaid'&&window.mermaid;
      return '<pre><div>'+esc(lang)+'<span><button data-do="snippet">Copia</button> <button data-do="editcode">Canvas</button></span></div><code data-lang="'+esc(lang)+'">'+highlight(src,lang)+'</code></pre>'+(diagram?'<div class="diagram" data-diagram="'+esc(src)+'"></div>':'');
    }
    const lines=p.replace(/\$\$\n([\s\S]*?)\n\$\$/g,(_,v)=>'$$'+v.replace(/\n/g,' ')+'$$').split('\n'),out=[];
    const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(v=>inline(v.trim()));
    for(let n=0;n<lines.length;n++){
      const l=lines[n],h=l.match(/^(#{1,6}) (.*)/);
      if(l.includes('|')&&/^\s*\|?\s*:?-{3,}/.test(lines[n+1]||'')){
        let rows='<tr><th>'+cells(l).join('</th><th>')+'</th></tr>';n++;
        while(lines[n+1]?.includes('|'))rows+='<tr><td>'+cells(lines[++n]).join('</td><td>')+'</td></tr>';
        out.push('<section class="table"><table>'+rows+'</table></section>');
      }else if(h)out.push('<strong class="heading">'+inline(h[2])+'</strong>');
      else if(l.startsWith('> '))out.push('<blockquote>'+inline(l.slice(2))+'</blockquote>');
      else out.push(inline(l.replace(/^(\s*)[-*+] /,'$1• ')));
    }
    return out.join('\n')
  }).join('');
}
let serial=0;
export async function diagrams(){
  if(!window.mermaid)return;
  for(const node of document.querySelectorAll('[data-diagram]')){
    const code=node.dataset.diagram;node.removeAttribute('data-diagram');
    if(code.length>12000||/%%|<|>|click\s|https?:|url\s*\(/i.test(code.replaceAll('-->','').replaceAll('->>','')))continue;
    try{
      const {svg}=await window.mermaid.render('diagram'+(++serial),code);
      const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
      doc.querySelectorAll('script,foreignObject,iframe,object,image,a').forEach(el=>el.remove());
      for(const el of doc.querySelectorAll('*'))for(const attr of [...el.attributes])if(/^on|href/i.test(attr.name))el.removeAttribute(attr.name);
      if(doc.documentElement.tagName==='svg')node.replaceChildren(document.importNode(doc.documentElement,true));
    }catch{node.textContent='Controlla la sintassi del diagramma.'}
  }
}
export function compare(before,after){
  const a=before.split('\n'),b=after.split('\n');
  if(a.length*b.length>2000000)return 'Confronta blocchi più brevi.';
  const m=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)m[i][j]=a[i]===b[j]?1+m[i+1][j+1]:Math.max(m[i+1][j],m[i][j+1]);
  let i=0,j=0,res='';
  while(i<a.length||j<b.length){
    if(i<a.length&&a[i]===b[j]){res+='  '+esc(a[i++]);j++}
    else if(j===b.length||i<a.length&&m[i+1][j]>=m[i][j+1])res+='<del>− '+esc(a[i++])+'</del>';
    else res+='<ins>+ '+esc(b[j++])+'</ins>';
    res+='\n';
  }
  return res
}
