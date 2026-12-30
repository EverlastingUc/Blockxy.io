import { describe,it,expect } from "vitest";
import { deformMesh,fractureMesh,lodLevel,simplifyMesh,skinWeights,validateMesh } from "./advanced";
const mesh={positions:Float32Array.from([0,0,0,1,0,0,0,1,0,.01,.01,0,1,1,0]),indices:Uint32Array.from([0,1,2,3,1,2,1,4,2])};
describe("advanced geometry",()=>{
  it("merges duplicate nearby vertices and removes duplicate faces",()=>{
    const reduced=simplifyMesh(mesh,.1);validateMesh(reduced);expect(reduced.positions.length).toBe(12);expect(reduced.indices.length).toBe(6);
  });
  it("uses hysteretic LOD",()=>{
    expect(lodLevel(11,[10,20],0)).toBe(0);expect(lodLevel(12,[10,20],0)).toBe(1);expect(lodLevel(9.5,[10,20],1)).toBe(1);expect(lodLevel(8,[10,20],1)).toBe(0);
  });
  it("deforms a copy and preserves topology",()=>{
    const deformed=deformMesh(mesh,p=>({...p,y:p.y+1}));expect(deformed.positions[1]).toBe(1);expect(mesh.positions[1]).toBe(0);expect(deformed.indices).toEqual(mesh.indices);
  });
  it("fractures into local-indexed shells without losing faces",()=>{
    const parts=fractureMesh(mesh,[{x:0,y:0,z:0},{x:1,y:1,z:0}]);expect(parts.length).toBe(2);
    parts.forEach(validateMesh);expect(parts.reduce((n,p)=>n+p.indices.length,0)).toBe(mesh.indices.length);
  });
  it("provides normalized bone weights and rejects out-of-bounds mesh indices",()=>{
    expect(skinWeights(1,1,.5)).toEqual([.5,.5]);expect(skinWeights(2,1,.5)).toEqual([0,1]);
    expect(()=>validateMesh({positions:new Float32Array(3),indices:Uint32Array.from([0,0,2])})).toThrow();
  });
});
