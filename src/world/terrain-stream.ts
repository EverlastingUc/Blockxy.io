import { chunkKey, voxelToChunk, type ChunkPosition } from "./coordinates";
import { desiredChunkPositions } from "./streaming";
import type { SeededTerrain } from "./generation";
import type { VoxelWorld } from "./world";
import type { Vec3 } from "../physics/kinematics";
/** Budget materialization and release distant voxel buffers. Edits live in SeededTerrain. */
export class TerrainStream {
  private signature="";
  private pending:ChunkPosition[]=[];
  constructor(private world:VoxelWorld,private terrain:SeededTerrain){}
  update(eye:Vec3,distance:number,budget=4):boolean{
    const center=voxelToChunk({x:Math.floor(eye.x+.5),y:Math.floor(eye.y+.5),z:Math.floor(eye.z+.5)});
    const signature=chunkKey(center)+":"+distance;
    let changed=false;
    if(signature!==this.signature){
      this.signature=signature;
      const desired=desiredChunkPositions(center,distance,1).filter(p=>this.terrain.hasChunk(p));
      desired.sort((a,b)=>Math.hypot(a.x-center.x,a.z-center.z,(a.y-center.y)*2)-Math.hypot(b.x-center.x,b.z-center.z,(b.y-center.y)*2));
      this.pending=desired.filter(p=>!this.world.getChunk(p));
    for(const [key] of this.world.entries()){
        const [x,y,z]=key.split(",").map(Number);
        if(Math.hypot(x-center.x,z-center.z)>distance+1||Math.abs(y-center.y)>2){this.world.deleteChunk({x,y,z});changed=true;}
    }
    }
    for(let i=0;i<budget&&this.pending.length;i++){
      const p=this.pending.shift()!;if(!this.world.getChunk(p)){this.world.ensureChunk(p);changed=true;}
    }
    return changed;
  }
}
