import type {Preferences} from "./preferences";
import {rasterData,localRaster} from "./toolkit-options";
import {el,btn,field,control,movable} from "./toolkit-ui";
type Note={id:string;title:string;html:string};
type Coord={id:string;name:string;x:number;y:number;z:number};
type Notebook={active:string;notes:Note[];coords:Coord[];trashNotes:Note[];trashCoords:Coord[]};
const storageKey="blockxy.toolkit.notebook.v2",legacyKey="blockxy.toolkit.notes.v1";
const id=()=>crypto.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const newNote=():Note=>({id:id(),title:"New note",html:""});
const cleanNumber=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?Math.max(-30000000,Math.min(30000000,v)):0;
/** Rebuild a small rich-text subset instead of ever trusting imported markup. */
export function sanitizeNote(html:string):string{
 const parsed=el("template"),out=el("div");parsed.innerHTML=html.slice(0,1800000);
 const allowed=new Set(["B","STRONG","I","EM","U","BR","DIV","P","SPAN","FONT","IMG"]);
 function copy(n:Node,parent:HTMLElement){
  if(n.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(n.textContent??""));return;}
  if(!(n instanceof HTMLElement)||["SCRIPT","STYLE","IFRAME","OBJECT","SVG","MATH"].includes(n.tagName))return;
  if(!allowed.has(n.tagName)){for(const child of n.childNodes)copy(child,parent);return;}
  const e=document.createElement(n.tagName.toLowerCase());
  if(n.tagName==="IMG"){const src=n.getAttribute("src");if(!rasterData(src,450000))return;(e as HTMLImageElement).src=src;(e as HTMLImageElement).alt="Local note image";}
  const c=n.style.color||n.getAttribute("color");if(c&&/^(#[0-9a-f]{3,8}|rgb\([\d ,]+\)|[a-z]+)$/i.test(c))e.style.color=c;
  const size=n.style.fontSize;if(/^\d{1,2}px$/.test(size))e.style.fontSize=Math.max(10,Math.min(32,parseInt(size)))+"px";
  if(n.tagName==="FONT"){const f=Number(n.getAttribute("size"));if(f>=1&&f<=7)e.style.fontSize=[10,12,14,16,18,20,24][f-1]+"px";}
  for(const child of n.childNodes)copy(child,e);parent.append(e);
 }
 for(const node of parsed.content.childNodes)copy(node,out);return out.innerHTML;
}
function load():Notebook{
 const first=newNote(),empty={active:first.id,notes:[first],coords:[],trashNotes:[],trashCoords:[]};
 try{const v=JSON.parse(localStorage.getItem(storageKey)??"null");if(!v){first.html=el("div",localStorage.getItem(legacyKey)?.slice(0,12000)??"").innerHTML;return empty;}
 const notes=(a:unknown,limit:number):Note[]=>Array.isArray(a)?a.slice(0,limit).filter(n=>n&&typeof n.id==="string"&&typeof n.title==="string"&&typeof n.html==="string").map(n=>({id:n.id.slice(0,80),title:n.title.slice(0,60),html:sanitizeNote(n.html)})):[];
 const coords=(a:unknown):Coord[]=>Array.isArray(a)?a.slice(0,50).filter(n=>n&&typeof n.id==="string"&&typeof n.name==="string").map(n=>({id:n.id.slice(0,80),name:n.name.slice(0,60),x:cleanNumber(n.x),y:cleanNumber(n.y),z:cleanNumber(n.z)})):[];
 const list=notes(v.notes,10);return {active:list.some(n=>n.id===v.active)?v.active:list[0]?.id??first.id,notes:list.length?list:[first],coords:coords(v.coords),trashNotes:notes(v.trashNotes,30),trashCoords:coords(v.trashCoords)};
 }catch{return empty;}
}
let notebook:Notebook|undefined;
export function renderNotepad(root:HTMLElement,p:Preferences){
 const state=notebook??=load();root.classList.add("notebook-workspace");
 const handle=el("div","Notepad workspace");handle.className="toolkit-panel-title";root.append(handle);movable(root,handle);
 const tabs=el("div"),toolbar=el("div"),editor=el("div"),status=el("p"),coords=el("div"),trash=el("div");tabs.className="notebook-tabs";toolbar.className="toolkit-controls";editor.className="notebook-editor";editor.contentEditable="true";editor.setAttribute("role","textbox");editor.setAttribute("aria-multiline","true");editor.setAttribute("aria-label","Note content");editor.style.fontSize=p.noteFontSize+"px";editor.style.color=p.noteColor;editor.style.background=p.noteTheme==="dark"?"#152b40":p.noteTheme==="paper"?"#fff4d8":"#fff";status.setAttribute("role","status");
 const active=()=>state.notes.find(n=>n.id===state.active)!;
 const store=()=>{try{const data=JSON.stringify(state);if(data.length>2400000)throw Error();localStorage.setItem(storageKey,data);status.textContent="Saved locally.";}catch{status.textContent="Storage limit reached. Remove images or notes and retry.";}};
 const capture=()=>{if(editor.innerHTML.length>1800000){status.textContent="Note too large.";return false;}active().html=sanitizeNote(editor.innerHTML);return true;};
 const save=()=>{if(capture())store();};const changed=()=>{if(capture()){status.textContent=p.noteAutosave?"Saving…":"Unsaved changes";if(p.noteAutosave)store();}};
 const loadActive=()=>{editor.innerHTML=active().html;}; 
 const drawTabs=()=>{tabs.replaceChildren();for(const n of state.notes){const item=btn(n.title,()=>{if(!capture())return;state.active=n.id;loadActive();drawTabs();if(p.noteAutosave)store();});item.setAttribute("aria-pressed",String(n.id===state.active));item.ondblclick=()=>{const title=prompt("Rename note",n.title);if(title?.trim()){n.title=title.trim().slice(0,60);drawTabs();store();}};tabs.append(item);}tabs.append(btn("+",()=>{if(state.notes.length>=10){status.textContent="Maximum 10 notes.";return;}if(!capture())return;const n=newNote();state.notes.push(n);state.active=n.id;loadActive();drawTabs();store();}));};
 const command=(name:string,value?:string)=>{editor.focus();document.execCommand(name,false,value);changed();};
 for(const [title,cmd] of [["B","bold"],["I","italic"],["U","underline"]]){const b=btn(title,()=>command(cmd));b.title=cmd;b.onmousedown=e=>e.preventDefault();toolbar.append(b);}
 const color=control("color",p.noteColor);color.onchange=()=>command("foreColor",color.value);const size=el("select");[10,12,14,16,18,20,24].forEach((v,i)=>size.add(new Option(v+" px",String(i+1))));size.onchange=()=>command("fontSize",size.value);toolbar.append(field("Text color",color),field("Text size",size));
 const image=control("file","");image.accept="image/png,image/jpeg,image/webp";image.onchange=async()=>{const f=image.files?.[0];if(!f)return;const target=state.active;try{const src=await localRaster(f,512);if(!editor.isConnected||state.active!==target)return;if(!rasterData(src,450000))throw Error("Image exceeds note limit.");editor.focus();document.execCommand("insertImage",false,src);changed();}catch(e){status.textContent=e instanceof Error?e.message:"Image unavailable.";}image.value="";};toolbar.append(field("Local image",image));
 editor.oninput=changed;editor.ondrop=e=>e.preventDefault();editor.onpaste=e=>{e.preventDefault();document.execCommand("insertText",false,(e.clipboardData?.getData("text/plain")??"").slice(0,12000));changed();};
 const renderCoords=()=>{coords.replaceChildren(el("h3","Coordinates"),btn("Add coordinate",()=>{if(state.coords.length>=50)return;state.coords.push({id:id(),name:"New location",x:0,y:0,z:0});renderCoords();store();}));for(const c of state.coords){const row=el("div");row.className="notebook-coordinate";const name=control("text",c.name);name.maxLength=60;name.onchange=()=>{c.name=name.value;store();};row.append(field("Name",name));for(const key of ["x","y","z"] as const){const n=control("number",String(c[key]),-30000000,30000000);n.onchange=()=>{c[key]=cleanNumber(n.valueAsNumber);n.value=String(c[key]);store();};row.append(field(key.toUpperCase(),n),btn("+",()=>{c[key]=Math.abs(c[key]);n.value=String(c[key]);store();}),btn("−",()=>{c[key]=-Math.abs(c[key]);n.value=String(c[key]);store();}));}row.append(btn("Trash",()=>{state.trashCoords.unshift(c);state.trashCoords=state.trashCoords.slice(0,50);state.coords=state.coords.filter(x=>x!==c);store();renderCoords();renderTrash();}));coords.append(row);}};
 const renderTrash=()=>{trash.replaceChildren(el("h3","Trash"));if(!state.trashNotes.length&&!state.trashCoords.length)trash.append(el("p","Empty"));for(const n of state.trashNotes)trash.append(field(n.title,btn("Restore note",()=>{if(state.notes.length>=10){status.textContent="Maximum 10 notes.";return;}state.notes.push(n);state.trashNotes=state.trashNotes.filter(x=>x!==n);store();drawTabs();renderTrash();})));for(const c of state.trashCoords)trash.append(field(c.name,btn("Restore coordinate",()=>{if(state.coords.length>=50)return;state.coords.push(c);state.trashCoords=state.trashCoords.filter(x=>x!==c);store();renderCoords();renderTrash();})));};
 const trashDetails=el("details");trashDetails.append(el("summary","Trash and restore"),trash);
 const deleteNote=()=>{if(!capture()||!confirm("Move this note to trash?"))return;const n=active();state.trashNotes.unshift(n);state.trashNotes=state.trashNotes.slice(0,30);state.notes=state.notes.filter(x=>x!==n);if(!state.notes.length)state.notes.push(newNote());state.active=state.notes[0].id;loadActive();drawTabs();renderTrash();store();};
 root.append(tabs,toolbar,editor,btn("Rename note",()=>{const title=prompt("Rename note",active().title);if(title?.trim()){active().title=title.trim().slice(0,60);drawTabs();store();}}),btn("Save notes",save),btn("Delete note",deleteNote),status,coords,trashDetails);loadActive();drawTabs();renderCoords();renderTrash();
}
