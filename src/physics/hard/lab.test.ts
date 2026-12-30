import { describe,it,expect } from "vitest";
import * as THREE from "three";
import { HardLab,LAB_NAMES } from "./lab";
describe("hard lab lifecycle",()=>{
  it.each(LAB_NAMES.map((name,mode)=>({name,mode})))("creates, interacts with and cleans up $name",({name,mode})=>{
    const scene=new THREE.Scene(),origin={x:0,y:0,z:0};
    const lab=new HardLab(scene,mode,origin,()=>{});
    expect(lab.name).toBe(name);expect(scene.children).toContain(lab.group);
    for(let i=0;i<180;i++){if(i===30||i===90)lab.action();lab.step(1/60,{x:0,y:0,z:i/10});}
    expect(lab.status).toContain(name);expect(lab.status).not.toMatch(/NaN|Infinity/);
    let disposed=0;
    lab.group.traverse(obj=>{
      expect([obj.position.x,obj.position.y,obj.position.z].every(Number.isFinite)).toBe(true);
      if(obj instanceof THREE.Mesh||obj instanceof THREE.Line){
        const g=obj.geometry;expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
        g.addEventListener("dispose",()=>disposed++);
      }
    });
    lab.dispose();expect(scene.children).not.toContain(lab.group);expect(disposed).toBeGreaterThan(0);
  });
});
