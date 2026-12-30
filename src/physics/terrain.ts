import { BlockId } from "../world/registry";
import type { Vec3 } from "./kinematics";
import { liquidOf, type FluidSimulator } from "./fluids";
import type { VoxelWorld } from "../world/world";
import type { PlayerState } from "./player";

export interface MovementSurface { traction:number; conveyor?:Vec3; climbable?:boolean; liquid?: "water"|"lava"; current?:Vec3; submerged?:number; platformDelta?:Vec3; platformHeight?:number; rampHeight?:(x:number,z:number)=>number|undefined }
export const voxelAt=(position:Vec3)=>({x:Math.floor(position.x+.5),y:Math.floor(position.y+.5),z:Math.floor(position.z+.5)});
export function sampleMovement(world:VoxelWorld,fluids:FluidSimulator,player:PlayerState):MovementSurface {
  const eye=player.position, feet={...eye,y:eye.y-player.eyeHeight+.1};
  const floor=world.getBlock(voxelAt({...feet,y:feet.y-.2}));
  const body=voxelAt({...feet,y:feet.y+player.eyeHeight*.5});
  const id=world.getBlock(body), liquid=liquidOf(id)??liquidOf(world.getBlock(voxelAt(feet)));
  const cell=fluids.sample(body)??fluids.sample(voxelAt(feet));
  return {
    traction:floor===BlockId.Ice?.12:floor===BlockId.Snow?.65:1,
    conveyor:floor===BlockId.Conveyor?{x:2,y:0,z:0}:undefined,
    climbable:id===BlockId.Ladder||world.getBlock(voxelAt(feet))===BlockId.Ladder,
    liquid,current:cell?{x:cell.direction.x*2,y:cell.direction.y*2,z:cell.direction.z*2}:undefined,
    submerged:liquid?(liquidOf(world.getBlock(voxelAt(eye)))?1:.6):0,
  };
}
/** Moving kinematic deck position and per-tick displacement. */
export class MovingPlatform {
  position:Vec3;
  delta:Vec3={x:0,y:0,z:0};
  private time=0;
  constructor(readonly origin:Vec3,readonly halfWidth=1.5){this.position={...origin};}
  advance(dt:number):void{
    this.time+=dt;const next={...this.origin,x:this.origin.x+Math.sin(this.time)*2};
    this.delta={x:next.x-this.position.x,y:0,z:0};this.position=next;
  }
  supports(eye:Vec3,eyeHeight:number):boolean {
    return Math.abs(eye.x-this.position.x)<=this.halfWidth+.2 && Math.abs(eye.z-this.position.z)<=this.halfWidth+.2 &&
      Math.abs(eye.y-eyeHeight-(this.position.y+.15))<.18;
  }
  supportHeight(eye:Vec3):number|undefined {
    return Math.abs(eye.x-this.position.x)<=this.halfWidth+.2 && Math.abs(eye.z-this.position.z)<=this.halfWidth+.2
      ? this.position.y+.15:undefined;
  }
}

/** A walkable rectangular ramp rising along +X. Its geometry is also a static collision mesh. */
export class RampSurface {
  constructor(readonly origin:Vec3,readonly length=4,readonly height=2,readonly halfWidth=1.5){
    if(!(length>0&&height>0&&halfWidth>0))throw new RangeError("Ramp dimensions must be positive");
  }
  heightAt(x:number,z:number):number|undefined{
    const dx=x-this.origin.x;
    if(dx<0||dx>this.length||Math.abs(z-this.origin.z)>this.halfWidth)return undefined;
    return this.origin.y+dx/this.length*this.height;
  }
  geometry():{positions:Float32Array;indices:Uint32Array}{
    const w=this.halfWidth,l=this.length,h=this.height;
    const vertices=[[0,0,-w],[l,0,-w],[l,h,-w],[0,0,w],[l,0,w],[l,h,w]];
    return {
      positions:new Float32Array(vertices.flatMap(v=>[v[0]+this.origin.x,v[1]+this.origin.y,v[2]+this.origin.z])),
      indices:new Uint32Array([0,3,5,0,5,2,0,1,4,0,4,3,1,2,5,1,5,4,0,2,1,3,4,5]),
    };
  }
}
