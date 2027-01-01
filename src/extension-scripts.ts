export type ScriptMetadata={name:string;namespace:string;version:string;description:string;match:string[];grant:string[];runAt:string};
export type ScriptEntry={id:string;source:string;updated:number};
const KEY="blockxy.extension-scripts.v1";
const MAX=64_000;
export function parseScript(source:string):ScriptMetadata{
  if(source.length>MAX)throw Error("Script exceeds the 64,000 character limit.");
  const block=source.match(/^\s*\/\/\s*==UserScript==\s*\r?\n([\s\S]*?)^\s*\/\/\s*==\/UserScript==\s*$/m);
  if(!block)throw Error("A userscript metadata header is required.");
  const fields=new Map<string,string[]>();
  for(const line of block[1].split(/\r?\n/)){const m=line.match(/^\s*\/\/\s*@([\w-]+)\s+(.+?)\s*$/);if(m){const list=fields.get(m[1])??[];list.push(m[2]);fields.set(m[1],list);}}
  const one=(key:string,fallback="")=>fields.get(key)?.[0]??fallback;
  const name=one("name"),version=one("version","1.0.0");
  if(!name||name.length>80||!version||version.length>40)throw Error("Invalid script name or version.");
  return {name,namespace:one("namespace"),version,description:one("description"),match:fields.get("match")??[],grant:fields.get("grant")??[],runAt:one("run-at","document-idle")};
}
export function readScripts(storage:Pick<Storage,"getItem">):ScriptEntry[]{
  try{const data:unknown=JSON.parse(storage.getItem(KEY)??"[]");if(!Array.isArray(data))return [];
    return data.filter((v):v is ScriptEntry=>typeof v?.id==="string"&&typeof v?.source==="string"&&v.source.length<=MAX&&Number.isFinite(v.updated)).slice(0,30);
  }catch{return [];}
}
export function saveScripts(storage:Pick<Storage,"setItem">,entries:ScriptEntry[]){
  if(entries.length>30)throw Error("Script limit reached.");
  storage.setItem(KEY,JSON.stringify(entries));
}
export function mountScriptLibrary(storage:Storage,root:HTMLElement){
  const node=(tag:string,text="")=>{const el=document.createElement(tag);el.textContent=text;return el;};
  const button=(label:string,click:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=click;return b;};
  const starter="// ==UserScript==\n// @name         My extension\n// @namespace    blockxy.local\n// @version      1.0.0\n// @match        https://blockxy.io/*\n// @grant        none\n// ==/UserScript==\n";
  const message=node("p");message.role="status";
  const update=(list:ScriptEntry[])=>{saveScripts(storage,list);draw();};
  function download(entry:ScriptEntry){const url=URL.createObjectURL(new Blob([entry.source],{type:"text/plain"}));const a=document.createElement("a");a.href=url;a.download="blockxy-extension.user.js";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function editor(entry?:ScriptEntry,source=entry?.source??starter){
    root.replaceChildren(node("h3","Script editor"),message);
    const code=document.createElement("textarea");code.value=source;code.maxLength=MAX;code.rows=16;code.spellcheck=false;code.setAttribute("aria-label","Userscript source");code.className="extension-code";
    const preview=node("pre");const inspect=()=>{try{const m=parseScript(code.value);preview.textContent=[m.name+" "+m.version,m.namespace,m.description,"Matches: "+(m.match.join(", ")||"None"),"Grants: "+(m.grant.join(", ")||"None"),"Run at: "+m.runAt].join("\n");}catch(e){preview.textContent=String(e);}};
    code.addEventListener("input",inspect);inspect();
    root.append(code,preview,button("Save script",()=>{try{parseScript(code.value);const id=entry?.id??crypto.randomUUID();update([{id,source:code.value,updated:Date.now()},...readScripts(storage).filter(x=>x.id!==id)]);}catch(e){message.textContent=String(e);}}),button("Export source",()=>download({id:"",source:code.value,updated:0})),button("Back",draw));
  }
  function draw(){
    root.replaceChildren(node("h3","Local scripts"),node("p","Store and edit userscript source. Arbitrary JavaScript execution is not enabled."),message);
    const filter=document.createElement("input");filter.type="search";filter.placeholder="Search local scripts";filter.setAttribute("aria-label","Search local scripts");
    const file=document.createElement("input");file.type="file";file.accept=".js,.txt";file.setAttribute("aria-label","Import userscript");
    file.onchange=()=>{const selected=file.files?.[0];if(!selected)return;if(selected.size>MAX*4){message.textContent="Script file too large.";return;}void selected.text().then(source=>{parseScript(source);editor(undefined,source);}).catch(e=>{message.textContent=String(e);});};
    const list=node("div");
    function render(){list.replaceChildren();for(const entry of readScripts(storage)){let meta:ScriptMetadata;try{meta=parseScript(entry.source);}catch{continue;}if(!(meta.name+" "+meta.description).toLowerCase().includes(filter.value.toLowerCase()))continue;const row=node("article");row.className="community-card";row.append(node("strong",meta.name+" · "+meta.version),node("p",meta.description),button("Edit",()=>editor(entry)),button("Export",()=>download(entry)),button("Delete",()=>{if(confirm("Delete this script?"))try{update(readScripts(storage).filter(x=>x.id!==entry.id));}catch(e){message.textContent=String(e);}}));list.append(row);}if(!list.children.length)list.append(node("p","No scripts."));}
    filter.oninput=render;root.append(button("New script",()=>editor()),file,filter,list);render();
  }
  draw();
}
