import {TOOL_IDS,TOOL_LABELS,TOOL_ICONS,swapTool,validateToolkitOrder,formatStopwatch,type ToolId} from "./toolkit-model";
import {bindingLabel,canonicalKey,type Action} from "./input";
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
function notepad(root:HTMLElement,p:Preferences){
  const key="blockxy.toolkit.notes.v1";const area=element("textarea");area.maxLength=12000;area.rows=9;area.style.fontSize=p.noteFontSize+"px";area.style.color=p.noteColor;area.style.background=p.noteTheme==="dark"?"#152b40":p.noteTheme==="paper"?"#fff4d8":"#ffffff";area.setAttribute("aria-label","Personal notes");area.placeholder="Write your plans, coordinates or reminders…";
  try{area.value=localStorage.getItem(key)?.slice(0,12000)??"";}catch{/* optional persistence */}
  const status=element("p");const save=()=>{try{localStorage.setItem(key,area.value);status.textContent="Saved on this device.";}catch{status.textContent="Storage unavailable. Copy your notes before closing.";}};if(p.noteAutosave)area.oninput=save;
  root.append(area,button("Save notes",save),status);
}
let paintCanvas:HTMLCanvasElement|undefined;
function paint(root:HTMLElement,p:Preferences){
  if(!paintCanvas){paintCanvas=element("canvas");paintCanvas.width=800;paintCanvas.height=450;}
  const canvas=paintCanvas;canvas.className="toolkit-paint";canvas.style.backgroundColor=p.paintBackground;canvas.classList.toggle("paint-grid",p.paintGrid);canvas.setAttribute("aria-label","Drawing canvas");const ctx=canvas.getContext("2d");if(!ctx){root.append(element("p","Canvas unavailable."));return;}
  const color=element("input");color.type="color";color.value=p.paintColor;color.setAttribute("aria-label","Brush color");
  const size=element("input");size.type="range";size.min="1";size.max="40";size.value=String(p.paintSize);size.setAttribute("aria-label","Brush size");
  let drawing=false,eraser=false,lastX=0,lastY=0;
  const point=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height] as const;};
  const stroke=(x:number,y:number,nx:number,ny:number)=>{
    ctx.save();ctx.lineWidth=Number(size.value);ctx.lineCap="round";ctx.lineJoin="round";ctx.globalAlpha=eraser?1:p.paintOpacity/100;
    ctx.globalCompositeOperation=eraser?"destination-out":"source-over";ctx.strokeStyle=color.value;
    if(!eraser&&p.paintBrush==="gradient"){const g=ctx.createLinearGradient(0,0,canvas.width,canvas.height);g.addColorStop(0,color.value);g.addColorStop(1,p.paintGradientColor);ctx.strokeStyle=g;}
    if(!eraser&&p.paintBrush==="glow"){ctx.shadowColor=color.value;ctx.shadowBlur=ctx.lineWidth;}
    if(!eraser&&p.paintBrush==="calligraphy")ctx.lineWidth*=.4+.6*Math.abs(Math.sin(Math.atan2(ny-y,nx-x)));
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(nx,ny);ctx.stroke();ctx.restore();
  };
  canvas.onpointerdown=e=>{if(e.button!==0)return;drawing=true;canvas.setPointerCapture(e.pointerId);[lastX,lastY]=point(e);stroke(lastX,lastY,lastX+.01,lastY);};
  canvas.onpointermove=e=>{if(drawing){const [x,y]=point(e);stroke(lastX,lastY,x,y);lastX=x;lastY=y;}};canvas.onpointerup=canvas.onpointercancel=()=>{drawing=false;};
  const controls=element("div");controls.className="toolkit-paint-controls";controls.append(color,size,button("Brush",()=>eraser=false),button("Eraser",()=>eraser=true),button("Clear",()=>{if(confirm("Clear current drawing?"))ctx.clearRect(0,0,canvas.width,canvas.height);}),button("Export PNG",()=>{canvas.toBlob(blob=>{if(!blob)return;const a=element("a");a.href=URL.createObjectURL(blob);a.download="blockxy-art.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});}));
  root.append(controls,canvas);
}
function renderToolWorkspace(root:HTMLElement,id:ToolId,get:()=>Preferences,setKeyboard:(enabled:boolean)=>void){
  const panel=element("section");panel.className="toolkit-workspace";
  const p=get();
  if(id==="stopwatch")stopwatch(panel);else if(id==="notepad")notepad(panel,p);else if(id==="paint")paint(panel,p);
  else if(id==="keyboard"){
    const label=element("label","Show visual keyboard during gameplay ");const toggle=element("input");toggle.type="checkbox";toggle.checked=p.keyboardEnabled;toggle.onchange=()=>setKeyboard(toggle.checked);label.append(toggle);panel.append(label,element("p","Change the keyboard appearance in Settings → Toolkit."));
  }
  root.append(panel);
}
export function mountToolkit(get:()=>Preferences,setKeyboard:(enabled:boolean)=>void,canOpen:()=>boolean,onOpen:()=>void){
  const dialog=element("dialog");dialog.className="toolkit-dialog";dialog.setAttribute("aria-label","Blockxy toolkit");document.querySelector("#game")!.append(dialog);
  const hud=element("div");hud.id="toolkit-watch-hud";hud.hidden=true;document.querySelector("#game")!.append(hud);
  const showWheel=()=>{
    dialog.replaceChildren();const header=element("header");header.append(element("h2","Toolkit"),button("×",()=>dialog.close()));dialog.append(header,radialWheel(get().toolkitOrder,id=>{
      dialog.replaceChildren();const heading=element("header");heading.append(button("‹",showWheel),element("h2",TOOL_LABELS[id]),button("×",()=>dialog.close()));dialog.append(heading);renderToolWorkspace(dialog,id,get,setKeyboard);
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
    const p=get();keyboard.hidden=!p.keyboardEnabled||!playing();keyboard.dataset.theme=p.keyboardTheme;keyboard.dataset.position=p.keyboardPosition;keyboard.style.opacity=String(p.keyboardOpacity/100);applyCursorImage(p.cursorImage,p.cursorHotspot,p.cursorAsAim);keyboard.style.setProperty("--keyboard-scale",String(p.keyboardScale/100));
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
