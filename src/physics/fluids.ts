import { BlockId, getBlockDefinition } from "../world/registry";
import type { VoxelWorld } from "../world/world";
import { chunkOrigin, type VoxelPosition } from "../world/coordinates";
import type { Vec3 } from "./kinematics";

type Liquid = "water" | "lava";
export const liquidOf = (id: BlockId): Liquid | undefined =>
  id === BlockId.Water || id === BlockId.FlowingWater ? "water" :
    id === BlockId.Lava || id === BlockId.FlowingLava ? "lava" : undefined;
export const FLUID = {
  water: { density: 1000, viscosity: 1, temperature: 15, reach: 7, interval: 2, source: BlockId.Water, flow: BlockId.FlowingWater },
  lava: { density: 2800, viscosity: 8, temperature: 1100, reach: 3, interval: 8, source: BlockId.Lava, flow: BlockId.FlowingLava },
} as const;
const dirs = [{x:1,y:0,z:0},{x:-1,y:0,z:0},{x:0,y:0,z:1},{x:0,y:0,z:-1}];
const neighbours = [...dirs,{x:0,y:1,z:0},{x:0,y:-1,z:0}];
const key = (p: VoxelPosition) => `${p.x},${p.y},${p.z}`;
const plus = (a: VoxelPosition,b:VoxelPosition) => ({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const below = (p:VoxelPosition) => ({...p,y:p.y-1});
const above = (p:VoxelPosition) => ({...p,y:p.y+1});
interface Cell { liquid: Liquid; level: number; direction: Vec3 }

/** Bounded source-based cellular flow. Derived cells are regenerated from saved sources. */
export class FluidSimulator {
  private readonly pending = new Map<string,VoxelPosition>();
  private readonly cells = new Map<string,Cell>();
  private tick = 0;
  private detach: () => void;
  private detachChunk:()=>void;
  constructor(private readonly world: VoxelWorld, readonly minY = -32, readonly budget = 256) {
    world.fluidLevel=p=>{const cell=this.sample(p);return cell?Math.ceil(7*cell.level/FLUID[cell.liquid].reach):0;};
    this.detach = world.onChange(({position}) => this.wake(position));
    this.detachChunk=world.onChunkLoaded((position,chunk)=>{
      const origin=chunkOrigin(position);
      chunk.forEachOccupied((p,id)=>{if(liquidOf(id))this.wake(plus(origin,p));});
      // A source may have been asleep on the other side of an unloaded border.
      for(let y=0;y<64;y++)for(let n=0;n<16;n++){
        for(const p of [
          {x:origin.x-1,y:origin.y+y,z:origin.z+n},
          {x:origin.x+16,y:origin.y+y,z:origin.z+n},
          {x:origin.x+n,y:origin.y+y,z:origin.z-1},
          {x:origin.x+n,y:origin.y+y,z:origin.z+16},
        ])if(this.world.isLoaded(p)&&liquidOf(this.world.getBlock(p)))this.wake(p);
      }
    });
    this.reset();
  }
  dispose(): void { this.detach(); this.detachChunk(); this.pending.clear(); this.cells.clear(); }
  pruneUnloaded():void{
    for(const [k,p] of this.pending)if(!this.world.isLoaded(p))this.pending.delete(k);
    for(const k of this.cells.keys()){const [x,y,z]=k.split(",").map(Number);if(!this.world.isLoaded({x,y,z}))this.cells.delete(k);}
  }
  wake(p:VoxelPosition): void {
    for (const n of [p,...neighbours.map(d=>plus(p,d))]) {
      if (this.world.isLoaded(n)&&n.y>=this.minY && n.y<=128) this.pending.set(key(n),n);
    }
  }
  reset(): void {
    this.pending.clear(); this.cells.clear();
    const derived:VoxelPosition[]=[];
    for (const [k,c] of this.world.entries()) {
      const [x,y,z]=k.split(",").map(Number), origin=chunkOrigin({x,y,z});
      c.forEachOccupied((local,id)=>{
        const p=plus(origin,local);
        if (id===BlockId.FlowingWater || id===BlockId.FlowingLava) derived.push(p);
        else if (liquidOf(id)) this.wake(p);
      });
    }
    for (const p of derived) this.world.setBlock(p,BlockId.Air);
  }
  sample(p:VoxelPosition): Cell | undefined {
    const id=this.world.getBlock(p), liquid=liquidOf(id);
    if (!liquid) return undefined;
    return id===FLUID[liquid].source ? {liquid,level:FLUID[liquid].reach,direction:{x:0,y:0,z:0}} : this.cells.get(key(p));
  }
  private candidate(p:VoxelPosition): Cell | undefined {
    const top=this.sample(above(p));
    if (top) return {...top,direction:{x:0,y:-1,z:0}};
    let best:Cell|undefined;
    for (const d of dirs) {
      const q=plus(p,d), donor=this.sample(q);
      if (!donor || donor.level<=1) continue;
      const lower=this.world.getBlock(below(q));
      // A free fall takes precedence over horizontal spreading.
      if (q.y>this.minY && lower===BlockId.Air) continue;
      if (!best || donor.level-1>best.level) best={liquid:donor.liquid,level:donor.level-1,direction:{x:-d.x,y:0,z:-d.z}};
    }
    return best;
  }
  step(center?:Vec3): number {
    this.tick++;
    let changed=0, examined=0;
    const batch:[string,VoxelPosition][]=[];
    for(const entry of this.pending){if(center&&Math.hypot(entry[1].x-center.x,entry[1].z-center.z)>48)continue;batch.push(entry);if(batch.length>=this.budget)break;}
    for (const [k,p] of batch) {
      this.pending.delete(k); examined++;
      if(!this.world.isLoaded(p)){this.cells.delete(k);continue;}
      const id=this.world.getBlock(p), own=liquidOf(id);
      const adjacent=neighbours.map(d=>this.world.getBlock(plus(p,d)));
      if (own==="lava" && adjacent.some(n=>liquidOf(n)==="water")) {
        this.cells.delete(k); this.world.setBlock(p,BlockId.Cobblestone); changed++; continue;
      }
      if (own==="water" && adjacent.includes(BlockId.Fire)) {
        for(const d of neighbours) { const n=plus(p,d); if(this.world.getBlock(n)===BlockId.Fire) this.world.setBlock(n,BlockId.Air); }
      }
      if (own && id===FLUID[own].source) continue;
      if (id!==BlockId.Air && id!==BlockId.Fire && !own) {this.cells.delete(k);continue;}
      const candidate=this.candidate(p);
      const liquid=candidate?.liquid??own;
      if (liquid && this.tick%FLUID[liquid].interval!==0) {this.pending.set(k,p);continue;}
      if (own && candidate && own!==candidate.liquid) {
        if (own==="lava") {this.cells.delete(k);this.world.setBlock(p,BlockId.Cobblestone);changed++;}
        continue;
      }
      if (candidate) {
        const old=this.cells.get(k);
        this.cells.set(k,candidate);
        if (id!==FLUID[candidate.liquid].flow) {this.world.setBlock(p,FLUID[candidate.liquid].flow);changed++;}
        else if(old?.level!==candidate.level || old?.liquid!==candidate.liquid){this.world.invalidate(p);this.wake(p);}
      } else if (own) {
        this.cells.delete(k);this.world.setBlock(p,BlockId.Air);changed++;
      }
    }
    return examined ? changed : 0;
  }
  /** Source blocks freeze and ice melts using explicit game-temperature thresholds. */
  thermalStep(positions: readonly VoxelPosition[], temperatureC:number):void {
    for (const p of positions) {
      const id=this.world.getBlock(p);
      if (id===BlockId.Water && temperatureC<=0 && this.world.getBlock(above(p))===BlockId.Air) this.world.setBlock(p,BlockId.Ice);
      if (id===BlockId.Ice && temperatureC>=5 && this.world.getBlock(above(p))===BlockId.Air) this.world.setBlock(p,BlockId.Water);
    }
  }
}
export function buoyantAcceleration(fluidDensity:number, bodyDensity:number, submerged:number, gravity:number):number {
  return gravity*fluidDensity/Math.max(1,bodyDensity)*Math.min(1,Math.max(0,submerged));
}
export function fluidDrag(velocity:Vec3, current:Vec3, viscosity:number, dt:number):Vec3 {
  const keep=Math.exp(-Math.max(0,viscosity)*dt);
  return {x:current.x+(velocity.x-current.x)*keep,y:current.y+(velocity.y-current.y)*keep,z:current.z+(velocity.z-current.z)*keep};
}
export function isSolid(id:BlockId):boolean {return id!==BlockId.Air && getBlockDefinition(id).collidable;}
