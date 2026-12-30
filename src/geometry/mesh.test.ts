import { describe, expect, it } from "vitest";
import { appendQuad, bounds, createGeometry } from "./mesh";
import { cameraArmDistance, CameraMotion } from "../camera/motion";
describe("geometry and camera",()=>{
  it("builds indexed quads with matching attribute counts",()=>{
    const mesh=createGeometry();
    appendQuad(mesh,[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],[0,0,1],[0,0,1,0,1,1,0,1],{x:2,y:0,z:0});
    expect(mesh.indices).toEqual([0,1,2,0,2,3]);expect(mesh.positions[0]).toBe(2);
    expect(mesh.normals.length).toBe(12);expect(mesh.uvs.length).toBe(8);
    expect(bounds([[2,-1,3],[0,4,1]])).toEqual({min:[0,-1,1],max:[2,4,3]});
    expect(bounds([])).toBeNull();
  });
  it("shortens the camera arm at walls and smooths FOV",()=>{
    expect(cameraArmDistance({x:0,y:0,z:0},{x:1,y:0,z:0},4,x=>x===2)).toBeLessThan(2);
    const motion=new CameraMotion();
    expect(motion.update(.1,5,true,true).fov).toBeGreaterThan(75);
    expect(motion.update(.1,0,false,false).fov).toBeLessThan(81);
  });
});
