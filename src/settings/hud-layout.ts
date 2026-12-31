export const hudActions={
  joystick:"Move",jump:"Jump / Up",down:"Crouch / Down",sprint:"Sprint",mine:"Break",place:"Place",
  inventory:"Bag",rotate:"Rotate",camera:"View",slide:"Slide",mode:"Mode",pause:"Pause",previous:"Prev",next:"Next",hotbar:"Hotbar"
} as const;
export type HudAction=keyof typeof hudActions;
export type HudControl={x:number;y:number;size:number;opacity:number;visible:boolean;locked:boolean};
export type HudLayout=Record<HudAction,HudControl>;
export type HudProfile={name:string;layout:HudLayout};
export const requiredHud=new Set<HudAction>(["joystick","jump","down","mine","place","inventory","pause","hotbar"]);
const positions:Record<HudAction,[number,number,number]>={joystick:[.15,.72,105],jump:[.88,.69,58],down:[.77,.82,48],sprint:[.29,.56,46],mine:[.91,.46,58],place:[.77,.48,58],inventory:[.85,.15,48],rotate:[.65,.34,44],camera:[.7,.15,44],slide:[.66,.68,44],mode:[.51,.15,44],pause:[.95,.09,44],previous:[.35,.80,38],next:[.64,.80,38],hotbar:[.5,.94,100]};
export function defaultLayout(left=false):HudLayout{
  return Object.fromEntries(Object.entries(positions).map(([id,[x,y,size]])=>[id,{x:left?1-x:x,y,size,opacity:85,visible:true,locked:false}])) as HudLayout;
}
const bound=(v:unknown,fallback:number,min:number,max:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function validateLayout(raw:unknown):HudLayout{
  const defaults=defaultLayout();
  if(!raw||typeof raw!=="object")return defaults;
  for(const id of Object.keys(defaults) as HudAction[]){
    const value=(raw as Record<string,unknown>)[id];if(!value||typeof value!=="object")continue;
    const v=value as Partial<HudControl>,d=defaults[id];
    defaults[id]={x:bound(v.x,d.x,0,1),y:bound(v.y,d.y,0,1),size:bound(v.size,d.size,32,150),opacity:bound(v.opacity,d.opacity,20,100),visible:requiredHud.has(id)||v.visible!==false,locked:v.locked===true};
  }
  return defaults;
}
export function defaultProfiles():HudProfile[]{return [{name:"Layout 1",layout:defaultLayout()},{name:"Layout 2",layout:defaultLayout(true)},{name:"Layout 3",layout:defaultLayout()}];}
export function validateProfiles(raw:unknown):HudProfile[]{
  if(!Array.isArray(raw))return defaultProfiles();
  const profiles=raw.slice(0,8).map((v,i)=>({name:typeof v?.name==="string"&&v.name.trim()?v.name.trim().slice(0,30):"Layout "+(i+1),layout:validateLayout(v?.layout)}));
  return profiles.length?profiles:defaultProfiles();
}
export function joystickVector(dx:number,dy:number,radius:number){
  const length=Math.hypot(dx,dy);if(length===0||radius<=0)return {x:0,y:0};
  const scale=Math.min(1,length/radius)/length;
  return {x:dx*scale,y:dy*scale};
}
export function controlStyle(control:HudControl,width:number,height:number){
  const size=Math.min(control.size,Math.min(width,height)*.38);
  const x=Math.max(size/2,Math.min(width-size/2,control.x*width));
  const y=Math.max(size/2,Math.min(height-size/2,control.y*height));
  return {left:x+"px",top:y+"px",width:size+"px",height:size+"px",opacity:String(control.opacity/100)};
}

export function hotbarGeometry(control:HudControl,width:number,height:number,nativeWidth:number,nativeHeight:number){
  const scale=Math.min(control.size/100,width/Math.max(1,nativeWidth),height/Math.max(1,nativeHeight));
  const w=nativeWidth*scale,h=nativeHeight*scale;
  return {x:Math.max(w/2,Math.min(width-w/2,control.x*width)),y:Math.max(h/2,Math.min(height-h/2,control.y*height)),w,h,scale};
}
