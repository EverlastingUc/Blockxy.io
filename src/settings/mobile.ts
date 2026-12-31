import {controlStyle,hotbarGeometry,hudActions,joystickVector,type HudAction} from "./hud-layout";
import {profileForDevice,type Preferences} from "./preferences";
export function mountMobile(root:HTMLElement,get:()=>Preferences,action:(id:HudAction,pressed:boolean)=>void){
  const layer=document.createElement("div");layer.className="mobile-hud";root.append(layer);
  let vector={x:0,y:0};
  const buttons=new Map<HudAction,HTMLButtonElement>();
  const pressed=new Map<HudAction,number>();
  let center={x:0,y:0};
  const thumb=document.createElement("span");thumb.className="joystick-thumb";
  for(const id of Object.keys(hudActions) as HudAction[]){
    if(id==="hotbar")continue;
    const b=document.createElement("button");b.type="button";b.className="mobile-control";b.setAttribute("aria-label",hudActions[id]);b.textContent=id==="joystick"?"":hudActions[id];
    b.dataset.control=id;if(id==="joystick"){b.classList.add("joystick");b.append(thumb);}
    b.onpointerdown=e=>{
      if(pressed.has(id))return;e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);pressed.set(id,e.pointerId);
      if(id==="joystick"){const r=b.getBoundingClientRect();center=get().joystickMode==="floating"?{x:e.clientX,y:e.clientY}:{x:r.left+r.width/2,y:r.top+r.height/2};move(e);}
      else action(id,true);
    };
    function move(e:PointerEvent){
      if(id!=="joystick"||pressed.get(id)!==e.pointerId)return;
      const radius=Math.max(12,b.clientWidth*.36);
      vector=joystickVector(e.clientX-center.x,e.clientY-center.y,radius);
      thumb.style.transform=`translate(calc(-50% + ${vector.x*radius}px),calc(-50% + ${vector.y*radius}px))`;
    }
    b.onpointermove=move;
    b.onlostpointercapture=e=>{if(pressed.get(id)!==e.pointerId)return;pressed.delete(id);if(id==="joystick"){vector={x:0,y:0};thumb.style.transform="translate(-50%,-50%)";}else action(id,false);};
    buttons.set(id,b);layer.append(b);
  }
  const hotbar=root.querySelector<HTMLElement>("#hotbar")!,name=root.querySelector<HTMLElement>("#selected-name")!;
  let previousSize="";
  function refresh(){
    const p=get(),layout=profileForDevice(p,layer.clientWidth,layer.clientHeight).layout;
    if(!layer.clientWidth||!layer.clientHeight){reset();return;}
    const dimensions=layer.clientWidth+":"+layer.clientHeight;if(previousSize!==dimensions){reset();previousSize=dimensions;}
    for(const [id,b] of buttons){const c=layout[id];Object.assign(b.style,controlStyle(c,layer.clientWidth,layer.clientHeight));b.hidden=!c.visible;}
    const g=hotbarGeometry({...layout.hotbar,size:layout.hotbar.size*p.hotbarScale/100},layer.clientWidth,layer.clientHeight,hotbar.offsetWidth,hotbar.offsetHeight);
    const left=layer.offsetLeft+g.x,top=layer.offsetTop+g.y;
    Object.assign(hotbar.style,{left:left+"px",top:top+"px",bottom:"auto",transformOrigin:"center",transform:`translate(-50%,-50%) scale(${g.scale})`,opacity:String(layout.hotbar.opacity/100)});
    Object.assign(name.style,{left:left+"px",top:Math.max(0,top-g.h/2-26)+"px",bottom:"auto"});
  }
  function reset(){
    for(const [id,pointer] of [...pressed]){pressed.delete(id);const b=buttons.get(id)!;if(b.hasPointerCapture(pointer))b.releasePointerCapture(pointer);if(id!=="joystick")action(id,false);}
    vector={x:0,y:0};thumb.style.transform="translate(-50%,-50%)";
  }
  new ResizeObserver(refresh).observe(layer);
  return {refresh,reset,vector:()=>vector};
}
