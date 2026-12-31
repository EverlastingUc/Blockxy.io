import { Chunk } from "./chunk";
import { chunkKey, chunkOrigin, indexToLocal, localVoxelIndex, voxelToChunk, voxelToLocal, type ChunkPosition, type VoxelPosition } from "./coordinates";
import { BlockId, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_WIDTH } from "./registry";

export const TERRAIN_VERSION=1;
export const WORLD_LIMIT=1_000_000;
export const normalizeSeed=(seed:string):string=>seed.trim().slice(0,128)||"Blockxy";
export function hashSeed(seed:string):number {
  let h=2166136261;
  for(const c of normalizeSeed(seed))h=Math.imul(h^c.codePointAt(0)!,16777619);
  return h>>>0;
}
function hash(seed:number,x:number,y:number,z:number):number{
  let n=seed^Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
const smooth=(v:number)=>v*v*(3-2*v);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export class TerrainGenerator {
  readonly seed:string;
  private readonly hash:number;
  constructor(seed:string){this.seed=normalizeSeed(seed);this.hash=hashSeed(this.seed);}
  private noise(x:number,z:number,scale:number,salt:number):number{
    const a=x/scale,b=z/scale,i=Math.floor(a),j=Math.floor(b),u=smooth(a-i),v=smooth(b-j);
    return mix(mix(hash(this.hash,i,salt,j),hash(this.hash,i+1,salt,j),u),mix(hash(this.hash,i,salt,j+1),hash(this.hash,i+1,salt,j+1),u),v);
  }
  height(x:number,z:number):number{
    return Math.floor(12+this.noise(x,z,90,1)*24+this.noise(x,z,25,2)*9+this.noise(x,z,8,3)*3);
  }
  private tree(x:number,z:number):boolean{
    return Math.abs(x)+Math.abs(z)>8 && hash(this.hash,x,8,z)<.012 && this.height(x,z)<40;
  }
  blockAt(p:VoxelPosition,columnTop?:number):BlockId{
    const {x,y,z}=p;if(Math.abs(x)>WORLD_LIMIT||Math.abs(z)>WORLD_LIMIT||y< -32||y>=64)return BlockId.Air;
    const top=columnTop??this.height(x,z);
    if(y<=top){
      if(y===-32)return BlockId.Bedrock;
      const sandy=top<20;
      if(y===top)return sandy?BlockId.Sand:top>43?BlockId.Snow:BlockId.Grass;
      if(y>=top-3)return sandy?BlockId.Sandstone:BlockId.Dirt;
      const ore=hash(this.hash,x,y,z);
      if(y< -12&&ore<.004)return BlockId.DiamondOre;
      if(y< 2&&ore<.015)return BlockId.GoldOre;
      if(ore<.035)return BlockId.IronOre;
      if(ore<.065)return BlockId.CoalOre;
      return BlockId.Stone;
    }
    if(y>top+8||y<14)return BlockId.Air;
    if(this.tree(x,z)&&y<=top+4)return BlockId.OakLog;
    for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){
      const tx=x+dx,tz=z+dz;
      if(!this.tree(tx,tz))continue;
      const dy=y-this.height(tx,tz)-4;
      if(dy>=-1&&dy<=2&&Math.abs(dx)+Math.abs(dz)+Math.abs(dy)<=3)return BlockId.Leaves;
    }
    return BlockId.Air;
  }
  generate(position:ChunkPosition):Chunk{
    const c=new Chunk(),o=chunkOrigin(position);
    if(position.y!==0&&position.y!==-1)return c;
    // Generate each column once; tree crowns are sampled across chunk edges.
    for(let z=0;z<CHUNK_DEPTH;z++)for(let x=0;x<CHUNK_WIDTH;x++){
      const wx=o.x+x,wz=o.z+z,top=this.height(wx,wz);
      if(Math.abs(wx)>WORLD_LIMIT||Math.abs(wz)>WORLD_LIMIT)continue;
      for(let y=Math.max(0,-32-o.y);y<Math.min(CHUNK_HEIGHT,top+9-o.y);y++){
        c.blocks[x+CHUNK_WIDTH*(z+CHUNK_DEPTH*y)]=this.blockAt({x:wx,y:o.y+y,z:wz},top);
      }
    }
    return c;
  }
}
export interface SeedEdit {position:VoxelPosition;id:BlockId}
export interface SeedSave {version:3;generatorVersion:1;seed:string;edits:SeedEdit[]}
/** Immutable terrain + sparse permanent edits. Air edits are intentional deletions. */
export class SeededTerrain {
  readonly generator:TerrainGenerator;
  private readonly edits=new Map<string,Map<number,BlockId>>();
  constructor(seed:string){this.generator=new TerrainGenerator(seed);}
  get seed():string{return this.generator.seed;}
  get editCount():number{return [...this.edits.values()].reduce((n,m)=>n+m.size,0);}
  blockAt(p:VoxelPosition):BlockId{
    return this.edits.get(chunkKey(voxelToChunk(p)))?.get(localVoxelIndex(voxelToLocal(p)))??this.generator.blockAt(p);
  }
  generate(p:ChunkPosition):Chunk{
    const c=this.generator.generate(p);
    for(const [index,id] of this.edits.get(chunkKey(p))??[])c.blocks[index]=id;
    return c;
  }
  hasChunk(p:ChunkPosition):boolean{return p.y===0||p.y===-1||this.edits.has(chunkKey(p));}
  record(p:VoxelPosition,id:BlockId,previous?:BlockId):void{
    // Derived flow is transient, including its later removal.
    if(id===BlockId.FlowingWater||id===BlockId.FlowingLava||((previous===BlockId.FlowingWater||previous===BlockId.FlowingLava)&&id===BlockId.Air))return;
    const key=chunkKey(voxelToChunk(p)),index=localVoxelIndex(voxelToLocal(p));
    let entries=this.edits.get(key);
    if(id===this.generator.blockAt(p)){entries?.delete(index);if(entries?.size===0)this.edits.delete(key);return;}
    if(!entries){entries=new Map();this.edits.set(key,entries);}entries.set(index,id);
  }
  save():SeedSave{
    const edits:SeedEdit[]=[];
    for(const [key,entries] of this.edits){
      const [x,y,z]=key.split(",").map(Number),o=chunkOrigin({x,y,z});
      for(const [i,id] of entries){const p=indexToLocal(i);edits.push({position:{x:o.x+p.x,y:o.y+p.y,z:o.z+p.z},id});}
    }
    return {version:3,generatorVersion:TERRAIN_VERSION,seed:this.seed,edits};
  }
  static parse(value:unknown):SeededTerrain{
    const s=value as Partial<SeedSave>|null;
    if(!s||s.version!==3||s.generatorVersion!==TERRAIN_VERSION||typeof s.seed!=="string"||s.seed!==normalizeSeed(s.seed)||!Array.isArray(s.edits))throw new TypeError("Invalid seeded save");
    const terrain=new SeededTerrain(s.seed),seen=new Set<string>();
    for(const edit of s.edits){
      const p=edit?.position,id=edit?.id;
      if(!p||![p.x,p.y,p.z].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=WORLD_LIMIT)||!Number.isInteger(id)||id<BlockId.Air||id>BlockId.Fire||id===BlockId.FlowingWater||id===BlockId.FlowingLava)throw new TypeError("Invalid seed edit");
      const key=`${p.x},${p.y},${p.z}`;if(seen.has(key))throw new TypeError("Duplicate seed edit");seen.add(key);
      terrain.record(p,id);
    }
    return terrain;
  }
}
