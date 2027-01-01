import type {Preferences} from "./preferences";
import {canonicalKey,bindingLabel} from "./input";
import {visualKeys,defaultVisualKeys,validateKeyboardLayout,type KeyboardLayout} from "./toolkit-options";
import {el,btn} from "./toolkit-ui";
const keyLabel=(key:string)=>key==="Mouse0"?"LMB":key==="Mouse1"?"MMB":key==="Mouse2"?"RMB":bindingLabel(key).replace("AltLeft","Alt");
const capLabel=(key:string)=>({ArrowUp:"↑",ArrowDown:"↓",ArrowLeft:"←",ArrowRight:"→",Backspace:"⌫"} as Record<string,string>)[key]??keyLabel(key);
let audio:AudioContext|undefined;
export function keySound(p:Preferences,preview=false){
 if((!p.keyboardSound&&!preview)||p.muted||p.master===0||p.keyboardVolume===0)return;
 try{audio??=new AudioContext();if(audio.state==="suspended"){void audio.resume().then(()=>keySound(p,preview)).catch(()=>{});return;}if(audio.state!=="running")return;
 const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;
 const kind=p.keyboardSoundType;const duration=kind==="soft"?.055:.035;o.type=kind==="soft"?"sine":kind==="retro"?"triangle":"square";o.frequency.setValueAtTime(kind==="soft"?580:kind==="retro"?360:kind==="voxel"?520:870,now);o.frequency.exponentialRampToValueAtTime(kind==="voxel"?760:220,now+duration);g.gain.setValueAtTime(Math.max(.001,p.master*p.keyboardVolume/10000*.09),now);g.gain.exponentialRampToValueAtTime(.001,now+duration);o.connect(g);g.connect(audio.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start(now);o.stop(now+duration);
 }catch{/* audio unavailable */}
}
function defaultPos(key:string,keys:string[],corner:string){const i=keys.indexOf(key),cols=keys.length>18?10:3;const x=(i%cols)*(cols===10?.09:.057),y=Math.floor(i/cols)*.075;return {x:corner.endsWith("right")?Math.max(0,.94-x):.015+x,y:corner.startsWith("top")?.09+y:Math.max(0,.80-y)};}
export function renderKeyboardConfig(root:HTMLElement,get:()=>Preferences,change:(layout:KeyboardLayout)=>void){
 const box=el("section");box.className="keyboard-config";const manager=el("div"),preview=el("div");manager.className="toolkit-key-manager";preview.className="keyboard-layout-preview";preview.setAttribute("aria-label","Drag keyboard keys to custom positions");
 function update(layout:KeyboardLayout){change(validateKeyboardLayout(layout));render();}
 function render(){const p=get(),layout=p.keyboardLayout;manager.replaceChildren();preview.replaceChildren();preview.dataset.theme=p.keyboardTheme;
  for(const key of visualKeys){const b=btn(keyLabel(key),()=>update({...layout,keys:layout.keys.includes(key)?layout.keys.filter(k=>k!==key):[...layout.keys,key]}));b.setAttribute("aria-pressed",String(layout.keys.includes(key)));manager.append(b);}
  const selected=layout.keys;for(const key of selected){const b=btn(capLabel(key),()=>{}),pos=layout.positions[key]??defaultPos(key,selected,p.keyboardPosition);b.className="visual-key";b.style.left=pos.x*100+"%";b.style.top=pos.y*100+"%";b.title=keyLabel(key)+" — Drag to move, right-click to remove";b.setAttribute("aria-label",keyLabel(key)+" placement");b.oncontextmenu=e=>{e.preventDefault();update({...layout,keys:selected.filter(k=>k!==key)});};let pointer:number|undefined,startX=0,startY=0;
   b.onpointerdown=e=>{if(e.button!==0)return;pointer=e.pointerId;const r=b.getBoundingClientRect();startX=e.clientX-r.left;startY=e.clientY-r.top;b.setPointerCapture(pointer);};b.onpointermove=e=>{if(pointer!==e.pointerId)return;const r=preview.getBoundingClientRect();b.style.left=Math.max(0,Math.min(1-b.offsetWidth/r.width,(e.clientX-r.left-startX)/r.width))*100+"%";b.style.top=Math.max(0,Math.min(1-b.offsetHeight/r.height,(e.clientY-r.top-startY)/r.height))*100+"%";};
   b.onpointerup=e=>{if(pointer!==e.pointerId)return;pointer=undefined;update({...layout,positions:{...layout.positions,[key]:{x:parseFloat(b.style.left)/100,y:parseFloat(b.style.top)/100}}});};b.onpointercancel=()=>{pointer=undefined;render();};preview.append(b);}
 }
 box.append(el("h3","Key manager"),manager,btn("Select all",()=>update({...get().keyboardLayout,keys:[...visualKeys]})),btn("Deselect all",()=>update({...get().keyboardLayout,keys:[]})),btn("Gameplay keys",()=>update({...get().keyboardLayout,keys:[...defaultVisualKeys]})),btn("Reset positions",()=>update({...get().keyboardLayout,positions:{}})),btn("Preview sound",()=>keySound(get(),true)),el("h3","Key placement"),preview);root.append(box);render();
}
export function mountVisualKeyboard(get:()=>Preferences,playing:()=>boolean){
 const overlay=el("div");overlay.className="toolkit-keyboard-overlay";overlay.setAttribute("aria-label","Visual gameplay keyboard");document.querySelector("#game")!.append(overlay);
 const nodes=new Map<string,HTMLElement>();let signature="";const pressed=new Set<string>();
 function refresh(){const p=get();overlay.hidden=!p.keyboardEnabled||!playing();overlay.dataset.theme=p.keyboardTheme;overlay.style.opacity=String(p.keyboardOpacity/100);overlay.style.setProperty("--keyboard-scale",String(p.keyboardScale/100));
 const current=JSON.stringify([p.keyboardLayout,p.keyboardPosition]);if(current!==signature){signature=current;nodes.clear();overlay.replaceChildren();for(const key of p.keyboardLayout.keys){const b=el("span",capLabel(key));b.setAttribute("aria-label",keyLabel(key));b.className="visual-key";const pos=p.keyboardLayout.positions[key]??defaultPos(key,p.keyboardLayout.keys,p.keyboardPosition);b.style.left=pos.x*100+"%";b.style.top=pos.y*100+"%";overlay.append(b);nodes.set(key,b);}}
 if(overlay.hidden)clear();}
 function clear(){pressed.clear();for(const b of nodes.values())b.classList.remove("pressed");}
 function input(code:string,on:boolean){code=canonicalKey(code);if(overlay.hidden)return;const node=nodes.get(code);if(!node)return;node.classList.toggle("pressed",on);if(on&&!pressed.has(code)){pressed.add(code);keySound(get());}else if(!on)pressed.delete(code);}
 window.addEventListener("keydown",e=>{if(!e.repeat)input(e.code,true);});window.addEventListener("keyup",e=>input(e.code,false));window.addEventListener("mousedown",e=>input("Mouse"+e.button,true));window.addEventListener("mouseup",e=>input("Mouse"+e.button,false));window.addEventListener("blur",clear);document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();});return {refresh};
}
