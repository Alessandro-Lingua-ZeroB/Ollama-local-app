import assert from 'node:assert/strict';
import {recentChats,startView,startModels} from './public/start.js';
import {lineOffset,selectionRange,substitute,findOffsets} from './public/editor.js';

const row=(id,data={})=>({id,title:'Conversazione '+id,updated:1,messages:[],...data});
const chats=[row('old',{fixed:true}),row('draft',{draft:'bozza',updated:2,star:true}),
  row('files',{files:[{}],updated:4}),row('new',{updated:8,messages:[{content:'ordinary'},{content:'ecco <script>',mark:true}]}),
  ...['archived','private','trash'].map(k=>row(k,{[k]:true,updated:10,star:true,draft:'test',messages:[{mark:true,content:'reserved'}]}))];
const ids=scope=>recentChats(chats,scope).map(x=>x.c.id);
assert.deepEqual(ids('recent'),['new','files','draft','old']);
assert.deepEqual(ids('draft'),['files','draft']);
assert.deepEqual(ids('star'),['draft']);
assert.deepEqual(ids('mark'),['new']);
const models=['qwen','coder','writer','offline'].map(id=>({id,name:id,installed:id!=='offline',mode:id==='coder'?'code':'chat',caps:[]}));
const favorites=new Set(['writer']);
assert.deepEqual(startModels(models,favorites,'qwen').map(x=>x.id),['qwen','writer','coder']);
const repos=[{root:'C:\\Sorgenti\\Demo',name:'Demo & Co',branch:'feature/<test>'}];
const display=(extra={})=>startView({icon:()=>'',logo:()=>'',chats,repos,models,favorites,...extra});
assert.match(display(),/Demo &amp; Co/);
assert.match(display({term:'Sorgenti demo'}),/feature\/&lt;test&gt;/);
assert.match(display({scope:'mark'}),/data-id="new:1"/);
assert.doesNotMatch(display({scope:'mark'}),/<script>|reserved/);
assert.doesNotMatch(display({term:'privat'}),/Conversazione private/);
const first=display({repos:[],models:[],setup:'<section>Guida</section>'});
assert.ok(first.startsWith('<section>Guida</section>'));
assert.doesNotMatch(first,/Modelli locali/);
assert.doesNotMatch(display({term:'demo',setup:'<section>Guida</section>'}),/Guida/);
assert.match(display({repos:[{...repos[0],active:true,changes:3,drafts:2}]}),/2 bozze/);

const code='alpha Alpha alphabet $alpha .[a] αalpha α\nseconda\n';
assert.deepEqual(findOffsets(code,'alpha',false,true),[0,6]);
assert.deepEqual(findOffsets(code,'alpha',true,true),[0]);
assert.deepEqual(findOffsets(code,'.[a]'),[28]);
assert.deepEqual(findOffsets('a+$^?.\\{}()|*[]','+$^?.\\{}()|*[]'),[1]);
assert.deepEqual(findOffsets('x',''),[]);
assert.equal(substitute('abc abc',[0,4],3,'$& \\1'),'$& \\1 $& \\1');
assert.equal(substitute('a a',[0,2],1,''),' ');
assert.throws(()=>substitute('a'.repeat(1000),Array.from({length:1000},(_,i)=>i),1,'à'.repeat(300)),/512 KiB/);
assert.equal(lineOffset('alfa\nbeta','2:3'),7);
assert.equal(lineOffset('alfa\n','2'),5);
for(const bad of ['0','2:5','3','12x','1:0','2.1','-1'])assert.equal(lineOffset('ab\ncd',bad),null);
assert.deepEqual(selectionRange('aa\nbb\ncc',1,6),{line:1,last:2,column:2,text:'a\nbb\n'});
assert.equal(selectionRange('\n',0,0).column,1);
console.log('Inizio ed editor · filtri, privacy, ricerca letterale, posizioni, sostituzioni e limiti OK');
