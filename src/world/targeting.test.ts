import { describe,it,expect } from "vitest";
import { targetBlock } from "./targeting";
describe("voxel targeting",()=>{
  it("targets an exact voxel even when merged mesh faces span many blocks",()=>{
    const hit=targetBlock({x:2,y:3,z:7},{x:0,y:0,z:-1},p=>p.z===2);
    expect(hit).toEqual({position:{x:2,y:3,z:2},normal:{x:0,y:0,z:1},distance:4.5});
  });
  it("supports negative coordinates and normalized reach",()=>{
    const origin={x:-2,y:0,z:0},occupied=(p:{x:number})=>p.x===-10;
    expect(targetBlock(origin,{x:-2,y:0,z:0},occupied,7)).toBeUndefined();
    expect(targetBlock(origin,{x:-2,y:0,z:0},occupied,8)?.normal.x).toBe(1);
  });
  it("handles empty space, zero directions and starting inside a block",()=>{
    expect(targetBlock({x:0,y:0,z:0},{x:0,y:0,z:0},()=>true)).toBeUndefined();
    expect(targetBlock({x:0,y:0,z:0},{x:0,y:1,z:0},()=>false)).toBeUndefined();
    expect(targetBlock({x:0,y:0,z:0},{x:0,y:1,z:0},()=>true)?.distance).toBe(0);
  });
});
