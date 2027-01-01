import {TOOL_IDS,TOOL_LABELS,TOOL_ICONS,swapTool,validateToolkitOrder,formatStopwatch,type ToolId} from "./toolkit-model";
import {renderNotepad} from "./toolkit-notepad";
import {renderPaint} from "./toolkit-paint";
import {mountVisualKeyboard} from "./toolkit-keyboard";
import {mountMouseTrail} from "./toolkit-trail";
import type {Preferences} from "./preferences";
import {applyCursorImage} from "./texture-custom";

const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text="")=>{const el=document.createElement(tag);el.textContent=text;return el;};
const button=(text:string,action:()=>void)=>{const b=element("button",text);b.type="button";b.onclick=action;return b;};

/** The slot elements never move or get replaced while interacting. */
export function radialWheel(order:readonly ToolId[],activate:(id:ToolId)=>void,reorder?:(order:ToolId[])=>void){
  const wheel=element("div");wheel.className="toolkit-wheel";wheel.setAttribute("aria-label",reorder?"Reorder toolkit tools":"Toolkit tools");
  const hub=element("div",reorder?"Drag to swap":"Toolkit");hub.className="toolkit-hub";wheel.append(hub);
  let current=validateToolkitOrder(order), selected=-1;
  let drag:{slot:number;pointer:number;x:number;y:number;active:boolean}|undefined;
  let suppressClick=false;
  const slots:HTMLButtonElement[]=[];
  const update=()=>slots.forEach((b,i)=>{const id=current[i];b.title=TOOL_LABELS[id];b.setAttribute("aria-label",TOOL_LABELS[id]+(reorder?", slot "+(i+1):""));if(reorder)b.setAttribute("aria-pressed",String(selected===i));b.children[0].textContent=TOOL_ICONS[id];b.children[1].textContent=TOOL_LABELS[id];});
  const swap=(a:number,b:number)=>{selected=-1;if(a!==b){current=swapTool(current,a,b);reorder?.(current);}update();};
  const hit=(x:number,y:number)=>slots.findIndex(b=>{const r=b.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;});
  const clear=()=>{drag=undefined;wheel.classList.remove("is-dragging");slots.forEach(b=>b.classList.remove("dragging","drop-target"));};
  current.forEach((_,i)=>{
    const b=button("",()=>{if(suppressClick){suppressClick=false;return;}if(!reorder){activate(current[i]);return;}if(selected<0){selected=i;update();}else swap(selected,i);});
    b.className="toolkit-slot";b.dataset.slot=String(i);b.draggable=false;
    const angle=i*2*Math.PI/current.length-Math.PI/2;b.style.left=(50+32*Math.cos(angle))+"%";b.style.top=(50+32*Math.sin(angle))+"%";
    const icon=element("span");icon.className="toolkit-icon";icon.setAttribute("aria-hidden","true");b.append(icon,element("span"));wheel.append(b);slots.push(b);
    if(reorder){
      b.onpointerdown=e=>{if(e.button!==0||drag)return;suppressClick=false;drag={slot:i,pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false};b.setPointerCapture(e.pointerId);};
      b.onpointermove=e=>{if(drag?.pointer!==e.pointerId)return;if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return;drag.active=true;selected=-1;update();wheel.classList.add("is-dragging");b.classList.add("dragging");const target=hit(e.clientX,e.clientY);slots.forEach((s,j)=>s.classList.toggle("drop-target",j===target&&j!==i));};
      b.onpointerup=e=>{if(drag?.pointer!==e.pointerId)return;const wasDrag=drag.active,target=hit(e.clientX,e.clientY);clear();if(wasDrag){suppressClick=true;if(target>=0)swap(i,target);else update();setTimeout(()=>{suppressClick=false;},0);}};
      b.onpointercancel=b.onlostpointercapture=()=>{if(drag){clear();update();}};
    }
  });
  update();return wheel;
}
export function renderToolkitConfig(root:HTMLElement,order:ToolId[],change:(value:ToolId[])=>void){
  const section=element("section");section.className="toolkit-config";
  section.append(element("h3","Tool wheel"),element("p","Press J to open the wheel. Drag tools between slots, or select two slots to swap them."));
  const host=element("div");section.append(host);
  const render=(current:ToolId[])=>host.replaceChildren(radialWheel(current,()=>{},change));
  section.append(button("Reset wheel",()=>{const next=[...TOOL_IDS];change(next);render(next);}));root.append(section);render(validateToolkitOrder(order));
}

let elapsed=0,startedAt:number|undefined,laps:number[]=[];
const watchTime=()=>elapsed+(startedAt===undefined?0:performance.now()-startedAt);
let watchPinned=false;
const watchViews=new Set<HTMLElement>();
function refreshWatch(){const text=formatStopwatch(watchTime());for(const view of watchViews){if(view.isConnected)view.textContent=text;else watchViews.delete(view);}const hud=document.getElementById("toolkit-watch-hud");if(hud){hud.hidden=!watchPinned;hud.textContent="◴ "+text;}}
let watchInterval:number|undefined;
function syncWatch(){refreshWatch();if(startedAt!==undefined&&watchInterval===undefined)watchInterval=window.setInterval(refreshWatch,80);else if(startedAt===undefined&&watchInterval!==undefined){clearInterval(watchInterval);watchInterval=undefined;}}
function stopwatch(root:HTMLElement){
  const value=element("output",formatStopwatch(watchTime()));value.className="toolkit-time";watchViews.add(value);
  const list=element("ol");const refresh=()=>{list.replaceChildren(...laps.map(ms=>element("li",formatStopwatch(ms))));syncWatch();};
  const start=button("Start / pause",()=>{if(startedAt===undefined)startedAt=performance.now();else{elapsed=watchTime();startedAt=undefined;}refresh();});
  const pin=element("input");pin.type="checkbox";pin.checked=watchPinned;pin.onchange=()=>{watchPinned=pin.checked;refreshWatch();};
  const label=element("label","Show stopwatch HUD ");label.append(pin);
  root.append(value,start,button("Lap",()=>{if(startedAt!==undefined&&laps.length<100){laps.push(watchTime());refresh();}}),button("Reset",()=>{elapsed=0;startedAt=undefined;laps=[];refresh();}),label,list);refresh();
}
function renderToolWorkspace(root:HTMLElement,id:ToolId,get:()=>Preferences,setKeyboard:(enabled:boolean)=>void){
  const panel=element("section");panel.className="toolkit-workspace";
  const p=get();
  if(id==="stopwatch")stopwatch(panel);else if(id==="notepad")renderNotepad(panel,p);else if(id==="paint")renderPaint(panel,p);
  else if(id==="keyboard"){
    const label=element("label","Show visual keyboard during gameplay ");const toggle=element("input");toggle.type="checkbox";toggle.checked=p.keyboardEnabled;toggle.onchange=()=>setKeyboard(toggle.checked);label.append(toggle);panel.append(label,element("p","Change the keyboard appearance in Settings → Toolkit."));
  }
  root.append(panel);
}
export function mountToolkit(get:()=>Preferences,setKeyboard:(enabled:boolean)=>void,canOpen:()=>boolean,onOpen:()=>void){
  const dialog=element("dialog");dialog.className="toolkit-dialog";dialog.setAttribute("aria-label","Blockxy toolkit");document.querySelector("#game")!.append(dialog);
  const hud=element("div");hud.id="toolkit-watch-hud";hud.hidden=true;document.querySelector("#game")!.append(hud);
  const showWheel=()=>{
    dialog.classList.remove("paint-active","note-active");dialog.replaceChildren();const header=element("header");header.append(element("h2","Toolkit"),button("×",()=>dialog.close()));dialog.append(header,radialWheel(get().toolkitOrder,id=>{
      dialog.classList.toggle("paint-active",id==="paint");dialog.classList.toggle("note-active",id==="notepad");dialog.replaceChildren();const heading=element("header");heading.append(button("‹",showWheel),element("h2",TOOL_LABELS[id]),button("×",()=>dialog.close()));dialog.append(heading);renderToolWorkspace(dialog,id,get,setKeyboard);
    }));const hint=element("p","Select a tool · J to close");hint.className="toolkit-hint";dialog.append(hint);
  };
  const open=()=>{if(dialog.open){dialog.close();return;}if(!canOpen()||document.querySelector("dialog[open]"))return;onOpen();showWheel();dialog.showModal();};
  window.addEventListener("keydown",e=>{if(e.code!=="KeyJ"||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.target instanceof HTMLElement&&(e.target.matches("input,textarea,select")||e.target.isContentEditable))return;if(dialog.open||canOpen()&&!document.querySelector("dialog[open]")){e.preventDefault();e.stopImmediatePropagation();open();}},true);
  return {open,isOpen:()=>dialog.open};
}

/** Native canvas effects; no global DOM interception or recording of input history. */
export function mountToolkitEffects(get:()=>Preferences,playing:()=>boolean,canvas?:HTMLCanvasElement){
  const keyboard=mountVisualKeyboard(get,playing),trail=mountMouseTrail(get);
  const refresh=()=>{
    const p=get();keyboard.refresh();trail.refresh();applyCursorImage(p.cursorImage,p.cursorHotspot,p.cursorAsAim);
    if(canvas)canvas.style.filter=p.enhancerEnabled?`brightness(${p.enhancerBrightness}%) contrast(${p.enhancerContrast}%) saturate(${p.enhancerSaturation}%) hue-rotate(${p.enhancerHue}deg) sepia(${p.enhancerSepia}%) invert(${p.enhancerInvert}%) blur(${p.enhancerBlur}px)`:"";
  };
  document.addEventListener("pointerlockchange",refresh);
  return {refresh};
}
