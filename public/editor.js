import {esc} from './render.js';

// Keep one undo per file across view changes, only while the same draft is alive.
const lastReplacement=new WeakMap();

// All offsets refer to the current textarea value (LF, UTF-16), never the file on disk.
export function selectionRange(text,start,end){
  const line=text.slice(0,start).split('\n').length;
  const last=line+(text.slice(start,end).replace(/\n$/,'').match(/\n/g)?.length||0);
  return {line,last,column:start?start-text.lastIndexOf('\n',start-1):1,text:text.slice(start,end)};
}

export function lineOffset(text,location){
  const match=location.trim().match(/^(\d+)(?::(\d+))?$/);
  if(!match)return null;
  const line=Number(match[1]),column=Number(match[2]||1),lines=text.split('\n');
  if(line<1||line>lines.length||column<1||column>lines[line-1].length+1)return null;
  return (line>1?lines.slice(0,line-1).join('\n').length+1:0)+column-1;
}

export function findOffsets(text,query,matchCase=false,whole=false){
  if(!query)return [];
  const literal=query.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');
  const pattern=whole?'(?<![\\p{L}\\p{N}_$])'+literal+'(?![\\p{L}\\p{N}_$])':literal;
  const re=new RegExp(pattern,matchCase?'gu':'giu');
  const offsets=[];
  let match;
  while((match=re.exec(text)))offsets.push(match.index);
  return offsets;
}

export function substitute(text,offsets,length,value){
  const max=512*1024;
  if(text.length+(value.length-length)*offsets.length>max)throw Error('La sostituzione supererebbe il limite di 512 KiB.');
  const parts=[];
  let from=0;
  for(const index of offsets){
    parts.push(text.slice(from,index),value);
    from=index+length;
  }
  const result=parts.join('')+text.slice(from);
  if(new TextEncoder().encode(result).length>max)throw Error('La sostituzione supererebbe il limite di 512 KiB.');
  return result;
}

export function editorBar(icon){
  const tool=(name,title,content)=>'<button type="button" class="dw-btn" data-w="editor" data-value="'+name+'" title="'+title+'" aria-label="'+title+'">'+content+'</button>';
  return '<div class="de-inline">'+tool('find','Trova nel file · Ctrl F',icon('search'))+
    tool('replace','Sostituisci · Ctrl H',icon('swap'))+tool('line','Vai alla riga · Ctrl G','L#')+
    '<button type="button" class="dw-btn" data-w="editor" data-value="expand" id="dw-expand" title="Espandi editor · Ctrl Maiusc E" aria-label="Espandi editor" aria-pressed="false">'+icon('expand')+'</button></div>';
}

export function searchBar(icon){
  const tool=(name,title,content,attr='')=>'<button type="button" class="dw-btn" data-w="editor" data-value="'+name+
    '" aria-label="'+title+'" title="'+title+'" '+attr+'>'+content+'</button>';
  return '<div id="dw-findbar" hidden><div class="de-inline">'+
    '<input type="text" id="dw-needle" aria-label="Trova nel file" placeholder="Trova nel file" autocomplete="off" maxlength="512">'+
    '<span id="dw-match" role="status"></span><div id="dw-find-options" class="de-inline">'+
    tool('case','Distingui maiuscole e minuscole','Aa','id="dw-case" aria-pressed="false"')+
    tool('word','Parola intera','[ab]','id="dw-word" aria-pressed="false"')+
    tool('previous','Precedente · Maiusc Invio',icon('up'))+tool('next','Successivo · Invio',icon('down'))+'</div>'+
    tool('goto','Vai alla posizione','Vai','id="dw-goto" hidden')+tool('close','Chiudi · Esc',icon('x'))+'</div>'+
    '<div id="dw-replacer" class="de-inline" hidden><input type="text" id="dw-sub" aria-label="Sostituisci con" placeholder="Sostituisci con" maxlength="1024" autocomplete="off">'+
    tool('one','Sostituisci occorrenza','Sostituisci','id="dw-one"')+tool('all','Sostituisci tutte le occorrenze','Tutte','id="dw-all"')+
    tool('undo','Annulla ultima sostituzione','Annulla','id="dw-revert" hidden')+'</div></div>';
}

export function fileTools({id,root,icon,status,report,doc}){
  const ed=id('editor'),bar=id('findbar'),needle=id('needle'),count=id('match');
  const highlight=id('highlight');
  let mode='',matchCase=false,whole=false,offsets=[],index=-1,markTop=0;
  id('revert').hidden=!lastReplacement.has(doc);
  const sync=()=>{
    if(!highlight.hidden)highlight.style.transform='translate('+(-ed.scrollLeft)+'px,'+(markTop-ed.scrollTop)+'px)';
  };
  // Mirror only the current line. The inactive textarea selection is invisible in WebView2.
  function mark(start){
    highlight.hidden=start===undefined||!mode||mode==='line';
    if(highlight.hidden)return;
    const from=start?ed.value.lastIndexOf('\n',start-1)+1:0;
    markTop=21*(ed.value.slice(0,from).split('\n').length-1);
    highlight.innerHTML=esc(ed.value.slice(from,start))+'<mark>'+esc(ed.value.slice(start,start+needle.value.length))+'</mark>';
    sync();
  }
  function expand(on){
    root().dataset.expanded=String(on);
    const b=id('expand'),verb=on?'Ripristina pannelli':'Espandi editor';
    b.title=verb+' · Ctrl Maiusc E';b.setAttribute('aria-label',verb);b.setAttribute('aria-pressed',String(on));
    b.innerHTML=icon(on?'collapse':'expand');
  }
  expand(root().dataset.expanded==='true');
  function move(start,end=start){
    ed.setSelectionRange(start,end);
    const {line,column}=selectionRange(ed.value,start,end);
    const height=ed.clientHeight||220;
    ed.scrollTop=Math.max(0,21*(line-1)-height*.35);
    const left=highlight.hidden?null:highlight.querySelector('mark')?.offsetLeft;
    ed.scrollLeft=Math.max(0,(left??(column-1)*8)-(ed.clientWidth||480)*.35);
    sync();ed.onselect();
  }
  function show(select=true){
    const has=offsets.length>0;
    count.textContent=needle.value?(has?(index+1)+' / '+offsets.length:'Nessun risultato'):'';
    id('one').disabled=id('all').disabled=!has;
    mark(has?offsets[index]:undefined);
    if(has&&select)move(offsets[index],offsets[index]+needle.value.length);
  }
  function refresh(start=ed.selectionStart,select=true){
    if(!mode||mode==='line')return;
    offsets=findOffsets(ed.value,needle.value,matchCase,whole);
    index=offsets.findIndex(pos=>pos>=start);
    if(index<0&&offsets.length)index=0;
    show(select);
  }
  function open(which){
    const range=selectionRange(ed.value,ed.selectionStart,ed.selectionEnd);
    const go=which==='line';
    if(go)needle.value=String(range.line);
    else if(range.text&&range.text.length<=512&&!range.text.includes('\n'))needle.value=range.text;
    else if(mode==='line')needle.value='';
    mode=which;bar.hidden=false;highlight.hidden=true;
    id('find-options').hidden=go;id('goto').hidden=!go;id('replacer').hidden=mode!=='replace';
    needle.placeholder=go?'Riga o riga:colonna':'Trova nel file';
    needle.setAttribute('aria-label',needle.placeholder);
    count.textContent=go?ed.value.split('\n').length+' righe':'';
    refresh();ed.onselect();
    needle.focus();needle.select();
  }
  function close(){
    if(mode==='line')needle.value='';
    mode='';bar.hidden=highlight.hidden=true;ed.focus();ed.onselect();
  }
  function replace(all){
    if(!offsets.length)return;
    const start=offsets[index],value=id('sub').value;
    if(!all&&(ed.selectionStart!==start||ed.selectionEnd!==start+needle.value.length)){
      show();status('Verifica la corrispondenza selezionata prima di sostituirla.');return;
    }
    const indices=all?offsets:[start];
    const next=substitute(ed.value,indices,needle.value.length,value);
    if(next===ed.value)return status('Il testo è invariato.');
    const snapshot={text:ed.value,start:ed.selectionStart,end:ed.selectionEnd};
    ed.value=next;ed.oninput();
    lastReplacement.set(doc,snapshot);id('revert').hidden=false;
    const pos=all?indices[0]:start;
    move(pos,pos+value.length);
    refresh(pos+value.length,!all);
    status(next===doc.original?'Testo di nuovo uguale al file sul disco.':
      (indices.length===1?'1 sostituzione':indices.length+' sostituzioni')+' · Ctrl+Z per annullare · Ctrl+S per il confronto');
  }
  function action(name){
    if(['find','replace','line'].includes(name))return open(name);
    if(name==='close')return close();
    if(name==='expand'){expand(root().dataset.expanded!=='true');ed.focus();return}
    if(name==='goto'){
      const position=lineOffset(ed.value,needle.value);
      if(position===null){count.textContent='Posizione non valida';needle.focus();return}
      close();move(position);return
    }
    if(name==='case'||name==='word'){
      if(name==='case')matchCase=!matchCase;else whole=!whole;
      id(name).setAttribute('aria-pressed',String(name==='case'?matchCase:whole));
      refresh();needle.focus();return
    }
    if(name==='next'||name==='previous'){
      if(!offsets.length)return;
      index=(index+(name==='previous'?-1:1)+offsets.length)%offsets.length;show();return;
    }
    if(name==='one'||name==='all')return replace(name==='all');
    if(name==='undo'&&lastReplacement.has(doc)){
      const {text,start,end}=lastReplacement.get(doc);
      ed.value=text;ed.oninput();move(start,end);refresh(start,false);
      status('Ultima sostituzione annullata.');
    }
  }
  function shortcut(e){
    if(e.isComposing)return false;
    const key=e.key.toLowerCase(),ctrl=(e.ctrlKey||e.metaKey)&&!e.altKey;
    if(ctrl&&!e.shiftKey&&key==='z'&&e.target===ed&&lastReplacement.has(doc)){
      e.preventDefault();action('undo');return true;
    }
    const name=ctrl&&!e.shiftKey?({f:'find',h:'replace',g:'line'})[key]:
      ctrl&&e.shiftKey&&key==='e'?'expand':key==='escape'?(mode?'close':root().dataset.expanded==='true'?'expand':''):
      key==='f3'?(mode&&mode!=='line'?(e.shiftKey?'previous':'next'):'find'):'';
    if(!name)return false;
    e.preventDefault();action(name);return true;
  }
  needle.oninput=()=>mode==='line'?count.textContent='':refresh();
  bar.onkeydown=e=>{
    if(shortcut(e)||e.isComposing||e.key!=='Enter'||![needle,id('sub')].includes(e.target))return;
    e.preventDefault();
    try{action(mode==='line'?'goto':e.target===needle?(e.shiftKey?'previous':'next'):'one')}catch(e){report(e)}
  };
  return {action,shortcut,sync,changed(){
    lastReplacement.delete(doc);id('revert').hidden=true;
    if(mode==='line')count.textContent=ed.value.split('\n').length+' righe';
    else refresh(ed.selectionStart,false);
  }};
}
