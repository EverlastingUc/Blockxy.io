import { describe, expect, it } from "vitest";
import { FluidSimulator, buoyantAcceleration, fluidDrag, liquidOf } from "./fluids";
import { BlockId } from "../world/registry";
import { VoxelWorld } from "../world/world";
import { createSaveV2, restoreWorld } from "../world/save";
const p=(x:number,y:number,z=0)=>({x,y,z});
const tick=(f:FluidSimulator,count=32)=>{for(let i=0;i<count;i++)f.step();};

describe("source-based voxel fluids",()=>{
  it("flows downward, spreads sideways on a floor and retracts after source removal",()=>{
    const w=new VoxelWorld();
    for(let x=-9;x<=9;x++)for(let z=-9;z<=9;z++)w.setBlock(p(x,0,z),BlockId.Stone);
    const f=new FluidSimulator(w,-2,2048);
    w.setBlock(p(0,3),BlockId.Water);tick(f,40);
    expect(w.getBlock(p(0,2))).toBe(BlockId.FlowingWater);
    expect(w.getBlock(p(1,1))).toBe(BlockId.FlowingWater);
    expect(f.sample(p(1,1))?.level).toBeLessThan(7);
    w.setBlock(p(0,3),BlockId.Air);tick(f,80);
    expect(w.getBlock(p(0,2))).toBe(BlockId.Air);
    expect(w.getBlock(p(1,1))).toBe(BlockId.Air);
  });
  it("uses different propagation speeds and solidifies lava touching water",()=>{
    const w=new VoxelWorld(), f=new FluidSimulator(w,-3);
    w.setBlock(p(0,4),BlockId.Lava);w.setBlock(p(3,4),BlockId.Water);
    tick(f,2);expect(w.getBlock(p(0,3))).toBe(BlockId.Air);
    expect(w.getBlock(p(3,3))).toBe(BlockId.FlowingWater);
    tick(f,10);expect(liquidOf(w.getBlock(p(0,3)))).toBe("lava");
    w.setBlock(p(1,4),BlockId.Water);tick(f,8);
    expect(w.getBlock(p(0,4))).toBe(BlockId.Cobblestone);
  });
  it("regenerates derived cells after save/load instead of creating accidental sources",()=>{
    const w=new VoxelWorld(),f=new FluidSimulator(w,-2);
    w.setBlock(p(0,2),BlockId.Water);tick(f);
    const saved=restoreWorld(createSaveV2(w));
    expect(saved.getBlock(p(0,2))).toBe(BlockId.Water);
    expect(saved.getBlock(p(0,1))).toBe(BlockId.Air);
    const restored=new FluidSimulator(saved,-2);tick(restored);
    expect(saved.getBlock(p(0,1))).toBe(BlockId.FlowingWater);
  });
  it("freezes and melts exposed source blocks and applies buoyancy/drag",()=>{
    const w=new VoxelWorld(),f=new FluidSimulator(w);w.setBlock(p(0,0),BlockId.Water);
    f.thermalStep([p(0,0)],-5);expect(w.getBlock(p(0,0))).toBe(BlockId.Ice);
    f.thermalStep([p(0,0)],8);expect(w.getBlock(p(0,0))).toBe(BlockId.Water);
    expect(buoyantAcceleration(1000,1000,1,22)).toBe(22);
    expect(fluidDrag({x:10,y:0,z:0},{x:2,y:0,z:0},3,1).x).toBeGreaterThan(2);
    expect(fluidDrag({x:10,y:0,z:0},{x:2,y:0,z:0},3,1).x).toBeLessThan(3);
  });
});
