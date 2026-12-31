import { BlockId } from "../world/registry";
import { chunkOrigin, type VoxelPosition } from "../world/coordinates";
import type { VoxelWorld } from "../world/world";
import type { Vec3 } from "./kinematics";
export type WeatherKind="clear"|"rain"|"snow"|"hail"|"storm";
export const WEATHER:Record<WeatherKind,{temperature:number;wind:Vec3;fallSpeed:number;size:number;light:number}>={
  clear:{temperature:15,wind:{x:0,y:0,z:0},fallSpeed:0,size:0,light:2.4},
  rain:{temperature:12,wind:{x:2,y:0,z:1},fallSpeed:12,size:.035,light:1.4},
  snow:{temperature:-5,wind:{x:1,y:0,z:.3},fallSpeed:2,size:.09,light:1.6},
  hail:{temperature:-2,wind:{x:3,y:0,z:2},fallSpeed:16,size:.11,light:1.4},
  storm:{temperature:8,wind:{x:7,y:0,z:3},fallSpeed:18,size:.05,light:.8},
};
export function cycleWeather(kind:WeatherKind):WeatherKind{
  return (["clear","rain","snow","hail","storm"] as const)[(["clear","rain","snow","hail","storm"] as const).indexOf(kind)+1]??"clear";
}
export function windAcceleration(wind:Vec3,resistance:number):Vec3{
  return {x:wind.x*resistance,y:wind.y*resistance,z:wind.z*resistance};
}
const flammable=(id:BlockId)=>[BlockId.OakLog,BlockId.OakPlanks,BlockId.Leaves,BlockId.Wool].includes(id);
const dir=[{x:1,y:0,z:0},{x:-1,y:0,z:0},{x:0,y:0,z:1},{x:0,y:0,z:-1},{x:0,y:1,z:0},{x:0,y:-1,z:0}];
const key=(p:VoxelPosition)=>`${p.x},${p.y},${p.z}`;
export class FireSimulator {
  private active=new Map<string,{p:VoxelPosition;age:number}>();
  private unsubscribe:()=>void;
  private detachChunk:()=>void;
  constructor(private world:VoxelWorld){
    this.unsubscribe=world.onChange(({position,current})=>{
      const k=key(position);if(current===BlockId.Fire)this.active.set(k,{p:position,age:0});else this.active.delete(k);
    });this.detachChunk=world.onChunkLoaded((position,chunk)=>{
      const o=chunkOrigin(position);
      chunk.forEachOccupied((p,id)=>{if(id===BlockId.Fire){const q={x:o.x+p.x,y:o.y+p.y,z:o.z+p.z};this.active.set(key(q),{p:q,age:0});}});
    });this.reset();
  }
  reset():void {
    this.active.clear();
    for(const [k,c] of this.world.entries()){
      const [x,y,z]=k.split(",").map(Number),o=chunkOrigin({x,y,z});
      c.forEachOccupied((p,id)=>{if(id===BlockId.Fire){const q={x:o.x+p.x,y:o.y+p.y,z:o.z+p.z};this.active.set(key(q),{p:q,age:0});}});
    }
  }
  get burning():readonly VoxelPosition[]{return [...this.active.values()].map(e=>e.p);}
  step(wet:boolean,budget=32):void{
    const batch=[...this.active.entries()].slice(0,budget);
    for(const [k,cell] of batch){
      this.active.delete(k);
      if(!this.world.isLoaded(cell.p)||this.world.getBlock(cell.p)!==BlockId.Fire)continue;
      cell.age++;
      if(wet||cell.age>=12){this.world.setBlock(cell.p,BlockId.Air);continue;}
      if(cell.age%3===0)for(const d of dir){
        const p={x:cell.p.x+d.x,y:cell.p.y+d.y,z:cell.p.z+d.z};
        if(this.world.isLoaded(p)&&flammable(this.world.getBlock(p)))this.world.setBlock(p,BlockId.Fire);
      }
      this.active.set(k,cell);
    }
  }
  dispose():void{this.unsubscribe();this.detachChunk();this.active.clear();}
}
/** Breadth-first light propagation with per-material absorption. */
export function propagateLight(origin:VoxelPosition,light:number,absorption:(p:VoxelPosition)=>number):Map<string,number>{
  const initial=Math.min(15,Math.max(0,Math.floor(light)));
  const result=new Map<string,number>(),queue=[{p:origin,level:initial}];
  if(initial===0)return result;
  result.set(key(origin),initial);
  for(let i=0;i<queue.length;i++){
    const {p,level}=queue[i],k=key(p);
    if(level<(result.get(k)??0))continue;
    for(const d of dir){
      const n={x:p.x+d.x,y:p.y+d.y,z:p.z+d.z},next=level-1-Math.max(0,absorption(n)),nk=key(n);
      if(next>(result.get(nk)??0)){result.set(nk,next);queue.push({p:n,level:next});}
    }
  }
  return result;
}
