// Requests and code samples for the local Ollama API. The server uses the same
// builder, so a trial from the app sends exactly the body shown in the sample.
export const defaultEndpoint='http://127.0.0.1:11434';
export const styles=[['ollama','Ollama'],['openai','Compatibile OpenAI']];
export const tasks=[['chat','Risposta completa'],['stream','Streaming'],['tools','Chiamata a strumento'],['embed','Embedding']];
export const languages=[['bash','curl · Bash'],['powershell','curl · PowerShell'],['python','Python'],['javascript','JavaScript']];
export const maxRounds=5;
export const starters={
  chat:'Spiega in una frase a cosa serve un modello linguistico locale.',
  stream:'Scrivi tre consigli brevi per chi prova un modello locale.',
  tools:'Che temperatura fa adesso a Roma?',
  embed:'Come aggiorno i driver della scheda grafica?'
};

// Demonstration tool. It reads fixed values and never leaves the page.
const city={type:'string',description:'Nome della città'};
export const tool={type:'function',function:{name:'get_temperature',description:'Restituisce la temperatura attuale di una città',parameters:{type:'object',required:['city'],properties:{city}}}};
const temperatures={Roma:'22°C',Milano:'18°C',Napoli:'24°C'};
const missing='Dato non disponibile';
export function runTool(name,args){
  if(name!==tool.function.name)return 'Strumento sconosciuto';
  return Object.hasOwn(temperatures,args?.city)?temperatures[args.city]:missing;
}

export const usable=m=>!m.caps?.length||m.caps.includes('completion')||m.caps.includes('embedding');
export function supports(m,task){
  const caps=m?.caps||[];
  if(task==='embed')return caps.includes('embedding');
  if(task==='tools')return caps.includes('completion')&&caps.includes('tools');
  return !caps.length||caps.includes('completion');
}

// style, task and model select the endpoint. messages continue a tool exchange.
export function apiRequest({style,task,model,prompt='',messages,thinking=false}){
  const openai=style==='openai';
  if(task==='embed')return {path:openai?'/v1/embeddings':'/api/embed',body:{model,input:prompt}};
  const body={model,messages:messages||[{role:'user',content:prompt}]};
  if(task==='tools')body.tools=[tool];
  // Ollama streams by default on /api, while /v1 follows the OpenAI default.
  if(!openai)body.stream=task==='stream';
  else if(task==='stream')body.stream=true;
  // Thinking models answer at once. Both fields come from the Ollama documentation.
  if(thinking)openai?body.reasoning_effort='none':body.think=false;
  return {path:openai?'/v1/chat/completions':'/api/chat',body};
}

// Normalise the two response formats for the trial panel.
export function readReply(style,task,data){
  if(task==='embed'){
    const vector=(style==='openai'?data.data?.[0]?.embedding:data.embeddings?.[0])||[];
    return {vector,calls:[],text:''};
  }
  const message=(style==='openai'?data.choices?.[0]?.message:data.message)||{};
  const calls=(message.tool_calls||[]).map(call=>{
    let args=call.function?.arguments;
    if(typeof args==='string')try{args=JSON.parse(args)}catch{args={}}
    return {id:call.id,name:call.function?.name,args:args||{}};
  });
  return {message,calls,text:message.content||''};
}
export const toolMessage=(style,call,content)=>style==='openai'
  ?{role:'tool',tool_call_id:call.id,content}
  :{role:'tool',tool_name:call.name,content};

// Returns the text of one streamed line: NDJSON from /api, server-sent events from /v1.
export function readLine(style,line){
  const text=line.trim().replace(/^data:\s*/,'');
  if(!text||text==='[DONE]')return '';
  const part=JSON.parse(text);
  if(part.error)throw Error(part.error.message||part.error);
  return (style==='openai'?part.choices?.[0]?.delta?.content:part.message?.content)||'';
}

class Name{constructor(name){this.name=name}}
const ref=name=>new Name(name);
// JSON string literals are also valid in Python and JavaScript.
export function literal(value,lang='json',pad=''){
  if(value instanceof Name)return value.name;
  const python=lang==='python';
  if(typeof value==='string')return JSON.stringify(value);
  if(value===null||typeof value!=='object')return python?({true:'True',false:'False',null:'None'})[value]??String(value):String(value);
  const inner=pad+(python?'    ':'  ');
  const key=k=>lang==='javascript'&&/^[a-z_$][\w$]*$/i.test(k)?k:JSON.stringify(k);
  const rows=Array.isArray(value)?value.map(v=>literal(v,lang,inner))
    :Object.entries(value).map(([k,v])=>lang==='javascript'&&v instanceof Name&&v.name===k?k:key(k)+': '+literal(v,lang,inner));
  const [open,end]=Array.isArray(value)?'[]':'{}',space=lang==='javascript'&&open==='{'?' ':'';
  const flat=open+space+rows.join(', ')+space+end;
  if(!flat.includes('\n')&&pad.length+flat.length<=84)return flat;
  return open+'\n'+rows.map(row=>inner+row).join(',\n')+'\n'+pad+end;
}
const named=(body,lang,pad='    ')=>Object.entries(body).map(([k,v])=>pad+k+'='+literal(v,lang,pad)+',\n').join('');
const looped=body=>({...body,messages:ref('messages'),tools:ref('tools')});

function curl(url,body,shell,stream){
  const json=literal(body);
  const flags=stream?' -N':'';
  if(shell==='powershell'){
    // ASCII input keeps accents intact with the default encoding of Windows PowerShell 5.1.
    const ascii=json.replace(/[^\x00-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    return "@'\n"+ascii+"\n'@ | curl.exe"+flags+' '+url+" -H 'Content-Type: application/json' -d '@-'";
  }
  return 'curl'+flags+' '+url+" -H 'Content-Type: application/json' -d '"+json.replaceAll("'","'\\''")+"'";
}
// A second request shows how to return the result of a tool call.
function exchange(style,prompt){
  const place=Object.keys(temperatures).find(name=>prompt.includes(name))||'Roma';
  const call=style==='openai'
    ?{id:'call_1',type:'function',function:{name:tool.function.name,arguments:JSON.stringify({city:place})}}
    :{function:{name:tool.function.name,arguments:{city:place}}};
  return [{role:'user',content:prompt},{role:'assistant',content:'',tool_calls:[call]},
    toolMessage(style,{id:'call_1',name:tool.function.name},temperatures[place])];
}

const pythonTool='def get_temperature(city):\n    # Dati dimostrativi: qui puoi interrogare una fonte reale.\n    return '+
  literal(temperatures,'python')+'.get(city, '+JSON.stringify(missing)+')\n\n\ntools = '+literal([tool],'python')+'\n';
const jsTool='function getTemperature(city) {\n  // Dati dimostrativi: qui puoi interrogare una fonte reale.\n  return '+
  literal(temperatures,'javascript')+'[city] ?? '+JSON.stringify(missing)+';\n}\n\nconst tools = '+literal([tool],'javascript')+';\n';

function python({url,base,style,task,body}){
  if(style==='openai'){
    const head='from openai import OpenAI\n\n# Il client richiede una chiave, Ollama in locale la ignora.\nclient = OpenAI(base_url='+JSON.stringify(base)+', api_key="ollama")\n\n';
    if(task==='embed')return head+'response = client.embeddings.create(\n'+named(body,'python')+')\nvector = response.data[0].embedding\nprint(len(vector), "dimensioni:", vector[:5])\n';
    if(task==='chat')return head+'response = client.chat.completions.create(\n'+named(body,'python')+')\nprint(response.choices[0].message.content)\n';
    if(task==='stream')return head+'stream = client.chat.completions.create(\n'+named(body,'python')+')\nfor chunk in stream:\n    if chunk.choices:\n        print(chunk.choices[0].delta.content or "", end="", flush=True)\nprint()\n';
    return 'import json\n\n'+head+'\n'+pythonTool+'messages = '+literal(body.messages,'python')+'\n\nfor _ in range('+maxRounds+'):\n    response = client.chat.completions.create(\n'+
      named(looped(body),'python','        ')+'    )\n    message = response.choices[0].message\n    messages.append(message)\n    if not message.tool_calls:\n        break\n'+
      '    for call in message.tool_calls:\n        arguments = json.loads(call.function.arguments)\n        if call.function.name == "get_temperature":\n            result = get_temperature(arguments.get("city"))\n        else:\n            result = "Strumento sconosciuto"\n'+
      '        print("Strumento:", call.function.name, arguments, "->", result)\n        messages.append({"role": "tool", "tool_call_id": call.id, "content": result})\n\nprint(message.content)\n';
  }
  const head='import json\nimport urllib.request\n\n';
  const request=(data,pad='')=>pad+'request = urllib.request.Request(\n'+pad+'    '+JSON.stringify(url)+',\n'+pad+'    data=json.dumps('+data+').encode(),\n'+pad+'    headers={"Content-Type": "application/json"},\n'+pad+')\n'+pad+'with urllib.request.urlopen(request) as response:\n';
  if(task!=='tools'){
    const start=head+'body = '+literal(body,'python')+'\n'+request('body');
    if(task==='embed')return start+'    vector = json.load(response)["embeddings"][0]\nprint(len(vector), "dimensioni:", vector[:5])\n';
    if(task==='chat')return start+'    answer = json.load(response)\nprint(answer["message"]["content"])\n';
    return start+'    for line in response:\n        part = json.loads(line)\n        if "error" in part:\n            raise RuntimeError(part["error"])\n        print(part["message"]["content"], end="", flush=True)\nprint()\n';
  }
  return head+'\n'+pythonTool+'messages = '+literal(body.messages,'python')+'\n\n\ndef chat():\n    body = '+literal(looped(body),'python','    ')+'\n'+request('body','    ')+'        return json.load(response)["message"]\n\n\n'+
    'for _ in range('+maxRounds+'):\n    message = chat()\n    messages.append(message)\n    if not message.get("tool_calls"):\n        break\n    for call in message["tool_calls"]:\n        name = call["function"]["name"]\n        arguments = call["function"]["arguments"]\n'+
    '        if name == "get_temperature":\n            result = get_temperature(arguments.get("city"))\n        else:\n            result = "Strumento sconosciuto"\n        print("Strumento:", name, arguments, "->", result)\n        messages.append({"role": "tool", "tool_name": name, "content": result})\n\nprint(message["content"])\n';
}

function javascript({url,base,style,task,body}){
  if(style==='openai'){
    const head='import OpenAI from "openai";\n\n// Il client richiede una chiave, Ollama in locale la ignora.\nconst client = new OpenAI({ baseURL: '+JSON.stringify(base)+', apiKey: "ollama" });\n\n';
    const payload=literal(body,'javascript');
    if(task==='embed')return head+'const response = await client.embeddings.create('+payload+');\nconst vector = response.data[0].embedding;\nconsole.log(vector.length, "dimensioni:", vector.slice(0, 5));\n';
    if(task==='chat')return head+'const response = await client.chat.completions.create('+payload+');\nconsole.log(response.choices[0].message.content);\n';
    if(task==='stream')return head+'const stream = await client.chat.completions.create('+payload+');\nfor await (const chunk of stream) process.stdout.write(chunk.choices[0]?.delta?.content ?? "");\nconsole.log();\n';
    return head+jsTool+'const messages = '+literal(body.messages,'javascript')+';\n\nlet message;\nfor (let round = 0; round < '+maxRounds+'; round++) {\n  const response = await client.chat.completions.create('+literal(looped(body),'javascript','  ')+');\n'+
      '  message = response.choices[0].message;\n  messages.push(message);\n  if (!message.tool_calls?.length) break;\n  for (const call of message.tool_calls) {\n    const args = JSON.parse(call.function.arguments);\n    const result = call.function.name === "get_temperature" ? getTemperature(args.city) : "Strumento sconosciuto";\n'+
      '    console.log("Strumento:", call.function.name, args, "->", result);\n    messages.push({ role: "tool", tool_call_id: call.id, content: result });\n  }\n}\nconsole.log(message.content);\n';
  }
  const send=(data,pad='')=>pad+'const response = await fetch('+JSON.stringify(url)+', {\n'+pad+'  method: "POST",\n'+pad+'  headers: { "Content-Type": "application/json" },\n'+pad+'  body: JSON.stringify('+data+')\n'+pad+'});\n'+pad+'if (!response.ok) throw new Error(await response.text());\n';
  if(task!=='tools'){
    const start='const body = '+literal(body,'javascript')+';\n'+send('body');
    if(task==='embed')return start+'const { embeddings } = await response.json();\nconsole.log(embeddings[0].length, "dimensioni:", embeddings[0].slice(0, 5));\n';
    if(task==='chat')return start+'const answer = await response.json();\nconsole.log(answer.message.content);\n';
    return start+'\nconst decoder = new TextDecoder();\nlet buffer = "";\nfor await (const chunk of response.body) {\n  buffer += decoder.decode(chunk, { stream: true });\n  const lines = buffer.split("\\n");\n  buffer = lines.pop();\n  for (const line of lines) {\n    const part = JSON.parse(line);\n    if (part.error) throw new Error(part.error);\n    process.stdout.write(part.message.content);\n  }\n}\nconsole.log();\n';
  }
  return jsTool+'const messages = '+literal(body.messages,'javascript')+';\n\nasync function chat() {\n  const body = '+literal(looped(body),'javascript','  ')+';\n'+send('body','  ')+'  return (await response.json()).message;\n}\n\n'+
    'let message;\nfor (let round = 0; round < '+maxRounds+'; round++) {\n  message = await chat();\n  messages.push(message);\n  if (!message.tool_calls?.length) break;\n  for (const call of message.tool_calls) {\n    const { name, arguments: args } = call.function;\n    const result = name === "get_temperature" ? getTemperature(args.city) : "Strumento sconosciuto";\n'+
    '    console.log("Strumento:", name, args, "->", result);\n    messages.push({ role: "tool", tool_name: name, content: result });\n  }\n}\nconsole.log(message.content);\n';
}

// One entry per block to copy. Commands never contain comments, because zsh
// does not accept them when a snippet is pasted into an interactive terminal.
export function examples({endpoint=defaultEndpoint,style='ollama',task='chat',model,prompt,thinking=false,language='bash',windows=false}){
  const text=prompt?.trim()||starters[task];
  const {path,body}=apiRequest({style,task,model,prompt:text,thinking});
  const url=endpoint+path;
  if(language==='bash'||language==='powershell'){
    const first=curl(url,body,language,task==='stream');
    if(task!=='tools')return [{title:'Terminale',code:first,lang:language}];
    const next=apiRequest({style,task,model,thinking,messages:exchange(style,text)}).body;
    return [{title:'1. Il modello chiede lo strumento',code:first,lang:language},
      {title:'2. Invia il risultato dello strumento',code:curl(url,next,language,false),lang:language}];
  }
  const source={url,base:endpoint+'/v1/',style,task,body};
  const isPython=language==='python';
  const command=isPython?(windows?'python':'python3'):'node';
  const file='esempio.'+(isPython?'py':'mjs');
  const blocks=[{title:file,code:(isPython?python:javascript)(source),lang:language,file},{title:'Esegui',code:command+' '+file,lang:'shell'}];
  if(style==='openai')blocks.unshift({title:'Installa il client (una volta, usa la rete)',code:isPython?command+' -m pip install openai':'npm install openai',lang:'shell'});
  return blocks;
}
