import type { Vec3 } from "../physics/kinematics";
import type { VoxelPosition } from "./coordinates";
export interface BlockTarget {position:VoxelPosition;normal:Vec3;distance:number}
/** Amanatides-Woo grid traversal, shifted by half a voxel because blocks are center-aligned. */
export function targetBlock(origin:Vec3,direction:Vec3,occupied:(p:VoxelPosition)=>boolean,reach=8):BlockTarget|undefined{
  const length=Math.hypot(direction.x,direction.y,direction.z);
  if(!length||!Number.isFinite(length)||!Number.isFinite(reach)||reach<0)return;
  const axes=["x","y","z"] as const;
  const p={x:Math.floor(origin.x+.5),y:Math.floor(origin.y+.5),z:Math.floor(origin.z+.5)};
  const d={x:direction.x/length,y:direction.y/length,z:direction.z/length};
  const step={x:Math.sign(d.x),y:Math.sign(d.y),z:Math.sign(d.z)};
  const next={x:Infinity,y:Infinity,z:Infinity};
  for(const a of axes)if(step[a])next[a]=(p[a]+step[a]*.5-origin[a])/d[a];
  let distance=0,normal={x:0,y:0,z:0};
  while(distance<=reach){
    if(occupied(p))return {position:{...p},normal,distance};
    let axis:typeof axes[number]="x";
    for(const a of axes)if(next[a]<next[axis])axis=a;
    distance=next[axis];if(distance>reach)break;
    p[axis]+=step[axis];next[axis]+=1/Math.abs(d[axis]);normal={x:0,y:0,z:0};normal[axis]=-step[axis];
  }
}
