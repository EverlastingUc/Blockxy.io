import { BlockId,getBlockDefinition } from "../world/registry";
import type { BlockId as Id } from "../world/registry";
/** Local padded light volume. Skylight enters from the top of the supplied volume. */
export function chunkLight(sample:(x:number,y:number,z:number)=>Id){
  const W=18,D=18,H=66,volume=W*D*H;
  const light=new Uint8Array(volume),blocked=new Uint8Array(volume),queue:number[]=[];
  const index=(x:number,y:number,z:number)=>x+W*(z+D*y);
  for(let z=0;z<D;z++)for(let x=0;x<W;x++){
    let sky=sample(x-1,64,z-1)&2048?0:15;
    for(let y=H-1;y>=0;y--){
      const i=index(x,y,z),raw=sample(x-1,y-1,z-1),id=raw&255;
      const opaque=id!==BlockId.Air&&getBlockDefinition(id).renderLayer==="opaque"&&id!==BlockId.Lava&&id!==BlockId.FlowingLava;
      blocked[i]=Number(opaque);
      if(opaque)sky=0;
      else if(id===BlockId.Water||id===BlockId.FlowingWater||id===BlockId.Leaves)sky=Math.max(0,sky-1);
      const emission=id===BlockId.Fire||id===BlockId.Lava||id===BlockId.FlowingLava?15:0;
      light[i]=Math.max(sky,emission,raw>>>12);
      if(emission>1)queue.push(i);
    }
  }
  // Only enqueue skylight at a gradient. Open sky needs no flood work.
  for(let y=0;y<H;y++)for(let z=0;z<D;z++)for(let x=0;x<W;x++){
    const i=index(x,y,z),level=light[i];
    if(level<=1)continue;
    if((x>0&&!blocked[i-1]&&light[i-1]<level-1)||
       (x<W-1&&!blocked[i+1]&&light[i+1]<level-1)||
       (z>0&&!blocked[i-W]&&light[i-W]<level-1)||
       (z<D-1&&!blocked[i+W]&&light[i+W]<level-1))queue.push(i);
  }
  for(let n=0;n<queue.length;n++){
    const i=queue[n],level=light[i]-1;if(level<=0)continue;
    const x=i%W,z=Math.floor(i/W)%D,y=Math.floor(i/(W*D));
    for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,z>0?i-W:-1,z<D-1?i+W:-1,y>0?i-W*D:-1,y<H-1?i+W*D:-1]){
      if(j>=0&&!blocked[j]&&light[j]<level){light[j]=level;queue.push(j);}
    }
  }
  return (x:number,y:number,z:number):number=>{
    if(x< -1||x>16||y< -1||y>64||z< -1||z>16)return 15;
    return light[index(x+1,y+1,z+1)];
  };
}
