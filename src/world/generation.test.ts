import { describe,it,expect } from "vitest";
import { TerrainGenerator,SeededTerrain } from "./generation";
import { TerrainStream } from "./terrain-stream";
import { VoxelWorld } from "./world";
import { BlockId } from "./registry";
import { chunkOrigin,indexToLocal } from "./coordinates";
import { BlockHistory } from "./history";
describe("seeded generation",()=>{
  it("reproduces terrain independently of generation order, including negative coordinates",()=>{
    const a=new TerrainGenerator("Ever"),b=new TerrainGenerator("Ever"),p={x:-4,y:0,z:6};
    b.generate({x:2,y:0,z:1});expect(a.generate(p).blocks).toEqual(b.generate(p).blocks);
    expect(new TerrainGenerator("Another").generate(p).blocks).not.toEqual(a.generate(p).blocks);
  });
  it("matches direct queries across chunk boundaries and vertical slabs",()=>{
    const g=new TerrainGenerator("seams");
    for(const p of [{x:-1,y:0,z:0},{x:0,y:0,z:0},{x:0,y:-1,z:0}]){
      const c=g.generate(p),o=chunkOrigin(p);
      for(let i=0;i<c.blocks.length;i+=17){const l=indexToLocal(i);expect(c.blocks[i]).toBe(g.blockAt({x:o.x+l.x,y:o.y+l.y,z:o.z+l.z}));}
    }
  });
  it("saves mined air, placements, and undo/redo across eviction",()=>{
    const t=new SeededTerrain("edits"),w=new VoxelWorld(t),h=new BlockHistory(w),p={x:0,y:t.generator.height(0,0),z:0},q={...p,y:p.y+8};
    const original=w.getBlock(p);h.edit(p,BlockId.Air);h.edit(q,BlockId.Bricks);
    w.deleteChunk({x:0,y:0,z:0});expect(w.getBlock(p)).toBe(BlockId.Air);expect(w.getBlock(q)).toBe(BlockId.Bricks);
    w.ensureChunk({x:0,y:0,z:0});expect(w.getBlock(q)).toBe(BlockId.Bricks);h.undo();h.undo();expect(w.getBlock(p)).toBe(original);expect(t.editCount).toBe(0);
    h.redo();h.redo();const restored=SeededTerrain.parse(JSON.parse(JSON.stringify(t.save())));expect(restored.blockAt(p)).toBe(BlockId.Air);expect(restored.blockAt(q)).toBe(BlockId.Bricks);
  });
  it("does not persist derived flow and rejects invalid saves",()=>{
    const t=new SeededTerrain("fluid");const p={x:0,y:60,z:0};t.record(p,BlockId.FlowingWater);t.record(p,BlockId.Air,BlockId.FlowingWater);expect(t.editCount).toBe(0);
    expect(()=>SeededTerrain.parse({...t.save(),generatorVersion:99})).toThrow();
    expect(()=>SeededTerrain.parse({...t.save(),edits:[{position:p,id:99}]})).toThrow();
  });
  it("streams distant terrain by budget, releases buffers and keeps edits",()=>{
    const t=new SeededTerrain("stream"),w=new VoxelWorld(t),s=new TerrainStream(w,t);
    s.update({x:0,y:30,z:0},2,2);expect(w.loadedChunkCount).toBe(2);
    const p={x:0,y:60,z:0};w.setBlock(p,BlockId.Bricks);
    s.update({x:20000,y:30,z:-16000},2,2);expect(w.loadedChunkCount).toBe(2);expect(w.getBlock(p)).toBe(BlockId.Bricks);
    s.update({x:0,y:30,z:0},2,100);expect(w.getBlock(p)).toBe(BlockId.Bricks);expect(w.loadedChunkCount).toBeLessThanOrEqual(26);
  });
});
