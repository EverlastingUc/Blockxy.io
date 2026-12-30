import { scale,subtract,length,type Vec3 } from "../kinematics";
export const atmosphericPressure=(height:number,seaLevel=101325):number=>seaLevel*Math.exp(-height/8434);
export const radiation=(temperatureK:number,ambientK:number,emissivity=.8):number=>emissivity*5.670374419e-8*(temperatureK**4-ambientK**4);
export interface ThermalCell {temperature:number;capacity:number;conductivity:number;fuel:number}
/** Pairwise heat exchange with capped energy transfer; temperatures are kelvin. */
export function exchangeHeat(a:ThermalCell,b:ThermalCell,dt:number,convection=0):void{
  const delta=a.temperature-b.temperature;
  const k=(a.conductivity+b.conductivity)*.5+Math.max(0,convection);
  const equilibrium=1/(1/a.capacity+1/b.capacity);
  const transfer=Math.sign(delta)*Math.min(Math.abs(delta)*equilibrium,Math.abs(delta)*k*dt);
  a.temperature-=transfer/a.capacity;b.temperature+=transfer/b.capacity;
}
export function thermalStep(cell:ThermalCell,ambient:number,dt:number,oxygen=1):number{
  const burn=cell.temperature>=520?Math.min(cell.fuel,Math.max(0,oxygen)*dt*.25):0;
  cell.fuel-=burn;cell.temperature+=burn*12000/cell.capacity;
  const loss=radiation(cell.temperature,ambient)*dt/cell.capacity;
  cell.temperature-=Math.sign(loss)*Math.min(Math.abs(loss),Math.abs(cell.temperature-ambient));
  return burn;
}
/** Conserved heightfield sediment transport. Closed sides, one directed move per tick. */
export function sedimentStep(heights:Float64Array,width:number,water:Float64Array,repose:number,rate:number):void{
  if(width<1||heights.length%width||water.length!==heights.length)throw new RangeError("Invalid terrain grid");
  const delta=new Float64Array(heights.length);
  for(let i=0;i<heights.length;i++){
    const neighbors=[i%width>0?i-1:-1,i%width<width-1?i+1:-1,i-width,i+width].filter(j=>j>=0&&j<heights.length);
    let lower=i;for(const j of neighbors)if(heights[j]<heights[lower])lower=j;
    if(lower===i)continue;
    const slope=heights[i]-heights[lower],quantity=Math.min(heights[i],Math.max(0,slope-repose)*Math.max(0,rate)+Math.max(0,water[i])*slope*.02);
    delta[i]-=quantity;delta[lower]+=quantity;
  }
  for(let i=0;i<heights.length;i++)heights[i]+=delta[i];
}
export const seismicMotion=(distance:number,time:number,magnitude:number):number=>magnitude*Math.sin(time*14-distance*2)*Math.exp(-distance*.18-time*.8);
export function blastImpulse(center:Vec3,point:Vec3,radius:number,strength:number):Vec3{
  const delta=subtract(point,center),d=length(delta);
  return d>0&&d<radius?scale(delta,strength*(1-d/radius)**2/d):{x:0,y:0,z:0};
}
/** Seeded lightning polyline for local weather effects. */
export function lightningPath(start:Vec3,end:Vec3,seed:number,segments=12):Vec3[]{
  let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  return Array.from({length:segments+1},(_,i)=>{
    const t=i/segments,jitter=Math.sin(Math.PI*t)*.9;
    return {x:start.x+(end.x-start.x)*t+(random()-.5)*jitter,y:start.y+(end.y-start.y)*t,z:start.z+(end.z-start.z)*t+(random()-.5)*jitter};
  });
}
