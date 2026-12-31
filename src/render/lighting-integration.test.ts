import { describe,it,expect } from "vitest";
import { buildChunkMesh } from "./mesher";
import { BlockId } from "../world/registry";
import type { TextureAtlasLayout } from "./atlas";
const atlas=new Map<string,{u0:number;v0:number;u1:number;v1:number}>(
  ["stone","fire"].flatMap(k=>Array.from({length:6},(_,i)=>[k+"_"+i,{u0:0,v0:0,u1:1,v1:1}] as const))
) as TextureAtlasLayout;
describe("lighting integration",()=>{
  it("writes varying vertex shades near occluders",()=>{
    const mesh=buildChunkMesh((x,y,z)=>y===0&&z===0&&(x===0||x===1)||x===1&&y===1&&z===0?BlockId.Stone:BlockId.Air,atlas,true);
    const colors=mesh.opaque.colors;
    expect(Array.from(colors).some((n,i)=>i%4!==3&&n<1)).toBe(true);
  });
});
