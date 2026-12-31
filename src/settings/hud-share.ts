import {hudActions,validateLayout,type HudAction,type HudLayout,type HudProfile} from "./hud-layout";
export const touchKeys=["touchSensitivity","touchHorizontal","touchVertical"] as const;
export type TouchSensitivity=Record<typeof touchKeys[number],number>;
const ids=Object.keys(hudActions) as HudAction[];
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function encodeHud(profile:HudProfile,sensitivity?:TouchSensitivity):string{
  const layout=validateLayout(profile.layout);
  const data={v:1,n:profile.name.slice(0,30),b:ids.map(id=>{const p=layout[id];return [Math.round(p.x*1000),Math.round(p.y*1000),Math.round(p.size),Math.round(p.opacity),(p.visible?1:0)|(p.locked?2:0)];}),...(sensitivity?{s:touchKeys.map(k=>Math.round(sensitivity[k]))}:{})};
  return "BXY1."+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function decodeHud(code:string):{profile:HudProfile;sensitivity?:TouchSensitivity}{
  const value=code.trim();if(value.length>4096||!/^BXY1\.[A-Za-z0-9_-]+$/.test(value))throw Error("Invalid HUD code");
  const raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(value.slice(5).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))));
  if(raw?.v!==1||typeof raw.n!=="string"||raw.n.length>30||!Array.isArray(raw.b)||raw.b.length!==ids.length)throw Error("Unsupported HUD data");
  const layout={} as HudLayout;
  ids.forEach((id,i)=>{
    const v=raw.b[i];
    if(!Array.isArray(v)||v.length!==5||!v.every(Number.isInteger)||v[0]<0||v[0]>1000||v[1]<0||v[1]>1000||v[2]<32||v[2]>150||v[3]<20||v[3]>100||v[4]<0||v[4]>3)throw Error("Invalid HUD control");
    layout[id]={x:v[0]/1000,y:v[1]/1000,size:v[2],opacity:v[3],visible:!!(v[4]&1),locked:!!(v[4]&2)};
  });
  let sensitivity:TouchSensitivity|undefined;
  if(raw.s!==undefined){
    if(!Array.isArray(raw.s)||raw.s.length!==3||!raw.s.every((v:unknown)=>typeof v==="number"&&Number.isInteger(v)&&v>=10&&v<=200))throw Error("Invalid sensitivity");
    sensitivity=Object.fromEntries(touchKeys.map((k,i)=>[k,clamp(raw.s[i],i?25:10,200)])) as TouchSensitivity;
  }
  return {profile:{name:raw.n.trim()||"Imported HUD",layout:validateLayout(layout)},sensitivity};
}
export class History<T>{
  private past:T[]=[];private future:T[]=[];
  constructor(private limit=40){}
  record(value:T){this.past.push(structuredClone(value));if(this.past.length>this.limit)this.past.shift();this.future=[];}
  undo(current:T):T|undefined{if(!this.past.length)return;this.future.push(structuredClone(current));return this.past.pop();}
  redo(current:T):T|undefined{if(!this.future.length)return;this.past.push(structuredClone(current));return this.future.pop();}
  get canUndo(){return this.past.length>0;}get canRedo(){return this.future.length>0;}
}
export function snap(value:number,grid:boolean,lines:number[]=[],threshold=.018){
  const bounded=clamp(value,0,1);
  const closest=lines.filter(v=>Math.abs(v-bounded)<=threshold).sort((a,b)=>Math.abs(a-bounded)-Math.abs(b-bounded))[0];
  return closest??(grid?Math.round(bounded*20)/20:bounded);
}
export function overlaps(boxes:{id:string;x:number;y:number;w:number;h:number}[]):Set<string>{
  const result=new Set<string>();
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2){result.add(a.id);result.add(b.id);}}
  return result;
}
