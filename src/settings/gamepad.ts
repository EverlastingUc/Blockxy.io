export const padDefaults={jump:0,down:1,inventory:3,sprint:10,slide:2,break:7,place:6,camera:9,rotate:8,pause:4,previous:14,next:15} as const;
export type PadAction=keyof typeof padDefaults;
export type PadBindings=Record<PadAction,number>;
export const padLabels:Record<PadAction,string>={jump:"Jump / fly up",down:"Crouch / fly down",inventory:"Inventory",sprint:"Sprint",slide:"Slide",break:"Break",place:"Place",camera:"Camera",rotate:"Rotate",pause:"Pause",previous:"Previous slot",next:"Next slot"};
export function validatePad(value:unknown):PadBindings{
  const out:PadBindings={...padDefaults};
  if(!value||typeof value!=="object")return out;
  for(const a of Object.keys(out) as PadAction[]){const n=(value as Record<string,unknown>)[a];if(typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<32)out[a]=n;}
  return new Set(Object.values(out)).size===Object.keys(out).length?out:{...padDefaults};
}
export function remapPad(bindings:PadBindings,id:PadAction,index:number):PadBindings|undefined{
  return Number.isInteger(index)&&index>=0&&index<32&&!Object.entries(bindings).some(([a,v])=>a!==id&&v===index)?{...bindings,[id]:index}:undefined;
}
export function stick(x:number,y:number,deadzone:number,curve:number){
  x=Number.isFinite(x)?x:0;y=Number.isFinite(y)?y:0;
  const r=Math.hypot(x,y),d=Math.min(.9,Math.max(0,deadzone));
  if(r<=d||!r)return {x:0,y:0};
  const magnitude=Math.pow(Math.min(1,(r-d)/(1-d)),Math.max(.25,curve));
  return {x:x/r*magnitude,y:y/r*magnitude};
}
export class PadEdges{
  private held=new Set<PadAction>();
  update(pad:Pick<Gamepad,"buttons">|undefined,bindings:PadBindings,threshold:number,dispatch:(a:PadAction,on:boolean)=>void){
    const next=new Set<PadAction>();
    for(const [action,index] of Object.entries(bindings) as [PadAction,number][]){const button=pad?.buttons[index];if(button&&(button.value>=threshold||button.pressed&&button.value===0))next.add(action);}
    for(const a of this.held)if(!next.has(a))dispatch(a,false);
    for(const a of next)if(!this.held.has(a))dispatch(a,true);
    this.held=next;
  }
  clear(dispatch:(a:PadAction,on:boolean)=>void){for(const a of this.held)dispatch(a,false);this.held.clear();}
}
export function activePad():Gamepad|undefined{try{return Array.from(navigator.getGamepads?.()??[]).find((pad):pad is Gamepad=>!!pad?.connected);}catch{return undefined;}}
