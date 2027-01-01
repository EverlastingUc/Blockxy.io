import {TOOL_IDS,TOOL_LABELS,TOOL_ICONS,swapTool,validateToolkitOrder,formatStopwatch,type ToolId} from "./toolkit-model";
import {bindingLabel,canonicalKey,type Action} from "./input";
import type {Preferences} from "./preferences";

const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text="")=>{const el=document.createElement(tag);el.textContent=text;return el;};
const button=(text:string,action:()=>void)=>{const b=element("button",text);b.type="button";b.onclick=action;return b;};

/** Shared radial layout: pointer drag and keyboard/tap select-and-swap. */
export function radialWheel(order:readonly ToolId[],activate:(id:ToolId)=>void,reorder?:(order:ToolId[])=>void){
  const wheel=element("div");wheel.className="toolkit-wheel";wheel.setAttribute("aria-label",reorder?"Reorder toolkit tools":"Toolkit tools");
  const hub=element("div",reorder?"Drag to swap":"Toolkit");hub.className="toolkit-hub";wheel.append(hub);
  let selected=-1,dragging=-1,startX=0,startY=0,moved=false;
  const slots:HTMLButtonElement[]=[];
  validateToolkitOrder(order).forEach((id,i)=>{
    const b=button("",()=>{if(moved){moved=false;return;}if(!reorder){activate(id);return;}if(selected<0){selected=i;slots.forEach((slot,j)=>slot.setAttribute("aria-pressed",String(j===i)));}else{reorder(swapTool(order,selected,i));}});
    b.className="toolkit-slot";b.dataset.slot=String(i);b.title=TOOL_LABELS[id];b.setAttribute("aria-label",TOOL_LABELS[id]+(reorder?", slot "+(i+1):""));
    const angle=i*Math.PI/4-Math.PI/2;b.style.left=(50+34*Math.cos(angle))+"%";b.style.top=(50+34*Math.sin(angle))+"%";
    const icon=element("span",TOOL_ICONS[id]);icon.className="toolkit-icon";icon.setAttribute("aria-hidden","true");
    const label=element("span",TOOL_LABELS[id]);b.append(icon,label);wheel.append(b);slots.push(b);
    if(reorder){
      b.onpointerdown=e=>{if(e.button!==0)return;dragging=i;startX=e.clientX;startY=e.clientY;moved=false;b.setPointerCapture(e.pointerId);};
      b.onpointermove=e=>{if(dragging===i&&Math.hypot(e.clientX-startX,e.clientY-startY)>7){moved=true;b.classList.add("dragging");const t=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>(".toolkit-slot");slots.forEach(s=>s.classList.toggle("drop-target",s===t&&s!==b));}};
      b.onpointerup=e=>{if(dragging!==i)return;dragging=-1;b.classList.remove("dragging");const t=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>(".toolkit-slot");slots.forEach(s=>s.classList.remove("drop-target"));if(moved&&t&&wheel.contains(t))reorder(swapTool(order,i,Number(t.dataset.slot)));};
      b.onpointercancel=()=>{dragging=-1;moved=false;slots.forEach(s=>s.classList.remove("dragging","drop-target"));};
    }
  });
  return wheel;
}
export function renderToolkitConfig(root:HTMLElement,order:ToolId[],change:(value:ToolId[])=>void){
  const section=element("section");section.className="toolkit-config";
  section.append(element("h3","Toolkit configuration"),element("p","Press J to open the wheel. Drag tools between slots, or select two slots to swap them."));
  const host=element("div");section.append(host);let current=validateToolkitOrder(order);
  const render=()=>host.replaceChildren(radialWheel(current,()=>{},next=>{current=next;change(next);render();}));
  section.append(button("Reset wheel",()=>{current=[...TOOL_IDS];change(current);render();}));root.append(section);render();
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
function notepad(root:HTMLElement){
  const key="blockxy.toolkit.notes.v1";const area=element("textarea");area.maxLength=12000;area.rows=9;area.setAttribute("aria-label","Personal notes");area.placeholder="Write your plans, coordinates or reminders…";
  try{area.value=localStorage.getItem(key)?.slice(0,12000)??"";}catch{/* optional persistence */}
  const status=element("p");const save=()=>{try{localStorage.setItem(key,area.value);status.textContent="Saved on this device.";}catch{status.textContent="Storage unavailable. Copy your notes before closing.";}};area.oninput=save;
  root.append(area,button("Save notes",save),status);
}
let paintCanvas:HTMLCanvasElement|undefined;
function paint(root:HTMLElement){
  if(!paintCanvas){paintCanvas=element("canvas");paintCanvas.width=800;paintCanvas.height=450;}
  const canvas=paintCanvas;canvas.className="toolkit-paint";canvas.setAttribute("aria-label","Drawing canvas");const ctx=canvas.getContext("2d");if(!ctx){root.append(element("p","Canvas unavailable."));return;}
  const color=element("input");color.type="color";color.value="#1f789a";color.setAttribute("aria-label","Brush color");
  const size=element("input");size.type="range";size.min="1";size.max="40";size.value="6";size.setAttribute("aria-label","Brush size");
  let drawing=false,eraser=false;const point=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height] as const;};
  canvas.onpointerdown=e=>{if(e.button!==0)return;drawing=true;canvas.setPointerCapture(e.pointerId);const [x,y]=point(e);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.01,y);ctx.strokeStyle=color.value;ctx.lineWidth=Number(size.value);ctx.lineCap="round";ctx.lineJoin="round";ctx.globalCompositeOperation=eraser?"destination-out":"source-over";ctx.stroke();};
  canvas.onpointermove=e=>{if(drawing){ctx.lineTo(...point(e));ctx.stroke();}};canvas.onpointerup=canvas.onpointercancel=()=>{drawing=false;};
  const controls=element("div");controls.className="toolkit-paint-controls";controls.append(color,size,button("Brush",()=>eraser=false),button("Eraser",()=>eraser=true),button("Clear",()=>{if(confirm("Clear current drawing?"))ctx.clearRect(0,0,canvas.width,canvas.height);}),button("Export PNG",()=>{canvas.toBlob(blob=>{if(!blob)return;const a=element("a");a.href=URL.createObjectURL(blob);a.download="blockxy-art.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});}));
  root.append(controls,canvas);
}
export function renderToolWorkspace(root:HTMLElement,id:ToolId){
  const panel=element("section");panel.className="toolkit-workspace";
  if(id==="stopwatch")stopwatch(panel);else if(id==="notepad")notepad(panel);else if(id==="paint")paint(panel);
  root.append(panel);
}
const toolCategories:Partial<Record<ToolId,string>>={display:"Display Enhancer",trail:"Mouse Trail",textures:"Texture Packs",keyboard:"Keyboard",keybinds:"PC Controls"};
export function mountToolkit(get:()=>Preferences,openSettings:(category:string)=>void,canOpen:()=>boolean,onOpen:()=>void){
  const dialog=element("dialog");dialog.className="toolkit-dialog";dialog.setAttribute("aria-label","Blockxy toolkit");document.querySelector("#game")!.append(dialog);
  const hud=element("div");hud.id="toolkit-watch-hud";hud.hidden=true;document.querySelector("#game")!.append(hud);
  const showWheel=()=>{
    dialog.replaceChildren();const header=element("header");header.append(element("h2","Toolkit"),button("×",()=>dialog.close()));dialog.append(header,radialWheel(get().toolkitOrder,id=>{
      const category=toolCategories[id];if(category){dialog.close();openSettings(category);return;}
      dialog.replaceChildren();const heading=element("header");heading.append(button("‹",showWheel),element("h2",TOOL_LABELS[id]),button("×",()=>dialog.close()));dialog.append(heading);renderToolWorkspace(dialog,id);
    }));const hint=element("p","Select a tool · J to close");hint.className="toolkit-hint";dialog.append(hint);
  };
  const open=()=>{if(dialog.open){dialog.close();return;}if(!canOpen()||document.querySelector("dialog[open]"))return;onOpen();showWheel();dialog.showModal();};
  window.addEventListener("keydown",e=>{if(e.code!=="KeyJ"||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.target instanceof HTMLElement&&(e.target.matches("input,textarea,select")||e.target.isContentEditable))return;if(dialog.open||canOpen()&&!document.querySelector("dialog[open]")){e.preventDefault();e.stopImmediatePropagation();open();}},true);
  return {open,isOpen:()=>dialog.open};
}

/** Native canvas effects; no global DOM interception or recording of input history. */
export function mountToolkitEffects(get:()=>Preferences,playing:()=>boolean,canvas?:HTMLCanvasElement){
  const keyboard=element("div");keyboard.className="toolkit-keyboard";keyboard.hidden=true;keyboard.setAttribute("aria-label","Visual gameplay keyboard");
  const codes:Action[]=["KeyW","KeyA","KeyS","KeyD","Space","ShiftLeft","ControlLeft","Break","Place"];
  const keys=new Map<Action,HTMLElement>();for(const code of codes){const key=element("span");keys.set(code,key);keyboard.append(key);}document.querySelector("#game")!.append(keyboard);
  const trail=element("canvas");trail.className="toolkit-trail";trail.hidden=true;document.querySelector("#game")!.append(trail);const ctx=trail.getContext("2d");
  let frame=0,points:{x:number;y:number;at:number}[]=[];let x=0,y=0;
  const refresh=()=>{
    const p=get();keyboard.hidden=!p.keyboardEnabled||!playing();keyboard.dataset.theme=p.keyboardTheme;keyboard.style.setProperty("--keyboard-scale",String(p.keyboardScale/100));
    for(const [action,key] of keys){const code=p.bindings[action];key.textContent=code==="Mouse0"?"LMB":code==="Mouse1"?"MMB":code==="Mouse2"?"RMB":bindingLabel(code).toUpperCase();}
    if(canvas)canvas.style.filter=p.enhancerEnabled?`brightness(${p.enhancerBrightness}%) contrast(${p.enhancerContrast}%) saturate(${p.enhancerSaturation}%) hue-rotate(${p.enhancerHue}deg) sepia(${p.enhancerSepia}%) invert(${p.enhancerInvert}%) blur(${p.enhancerBlur}px)`:"";
    trail.hidden=!p.trailEnabled||p.reducedMotion;if(trail.hidden){points=[];if(frame)cancelAnimationFrame(frame);frame=0;ctx?.clearRect(0,0,trail.width,trail.height);}
    if(keyboard.hidden)for(const key of keys.values())key.classList.remove("pressed");
  };
  const draw=()=>{frame=0;if(trail.hidden||!ctx)return;const p=get(),now=performance.now();points=points.filter(v=>now-v.at<550);ctx.clearRect(0,0,trail.width,trail.height);ctx.fillStyle=p.trailColor;for(const v of points){const alpha=Math.max(0,1-(now-v.at)/550);ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(v.x,v.y,Math.max(1,p.trailSize*alpha),0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;if(points.length)frame=requestAnimationFrame(draw);};
  window.addEventListener("pointermove",e=>{if(trail.hidden||!ctx)return;if(trail.width!==innerWidth||trail.height!==innerHeight){trail.width=innerWidth;trail.height=innerHeight;}if(document.pointerLockElement){x=Math.max(0,Math.min(innerWidth,(x||innerWidth/2)+e.movementX));y=Math.max(0,Math.min(innerHeight,(y||innerHeight/2)+e.movementY));}else{x=e.clientX;y=e.clientY;}points.push({x,y,at:performance.now()});if(points.length>get().trailLength)points.splice(0,points.length-get().trailLength);if(!frame)frame=requestAnimationFrame(draw);},{passive:true});
  const press=(code:string,on:boolean)=>{if(!keyboard.hidden)for(const [action,key] of keys)if(get().bindings[action]===canonicalKey(code))key.classList.toggle("pressed",on);};
  window.addEventListener("keydown",e=>press(e.code,true));window.addEventListener("keyup",e=>press(e.code,false));window.addEventListener("mousedown",e=>press("Mouse"+e.button,true));window.addEventListener("mouseup",e=>press("Mouse"+e.button,false));
  window.addEventListener("blur",()=>{for(const key of keys.values())key.classList.remove("pressed");});document.addEventListener("pointerlockchange",refresh);
  return {refresh};
}
