import { describe, expect, it } from "vitest";
import { createPlayer, overlapsSolid, PLAYER, stepPlayer, type PlayerInput } from "./player";
const input:PlayerInput={forward:0,right:0,vertical:0,yaw:0,sprint:false,jumpPressed:false,flying:false};
const floor=(x:number,y:number,z:number)=>Number.isFinite(x+z)&&y===0;
describe("player simulation",()=>{
  it("lands and jumps without penetrating the floor",()=>{
    const p=createPlayer({x:0,y:4,z:0});
    for(let i=0;i<120;i++)stepPlayer(p,input,1/60,floor);
    expect(p.grounded).toBe(true);expect(overlapsSolid(p.position,floor)).toBe(false);
    const y=p.position.y;stepPlayer(p,{...input,jumpPressed:true},1/60,floor);
    expect(p.position.y).toBeGreaterThan(y);
  });
  it("normalizes diagonal movement and respects yaw",()=>{
    const a=createPlayer({x:0,y:10,z:0}),b=createPlayer({x:0,y:10,z:0});
    stepPlayer(a,{...input,forward:1,flying:true},.08,()=>false);
    stepPlayer(b,{...input,forward:1,right:1,flying:true},.08,()=>false);
    expect(Math.hypot(a.velocity.x,a.velocity.z)).toBeCloseTo(PLAYER.flySpeed);
    expect(Math.hypot(b.velocity.x,b.velocity.z)).toBeCloseTo(PLAYER.flySpeed);
    a.position={x:0,y:10,z:0}; b.position={x:0,y:10,z:0};
    stepPlayer(a,{...input,forward:1,flying:true},1,()=>false);
    stepPlayer(b,{...input,forward:1,right:1,flying:true},1,()=>false);
    expect(Math.hypot(a.position.x,a.position.z)).toBeCloseTo(PLAYER.flySpeed);
    expect(Math.hypot(b.position.x,b.position.z)).toBeCloseTo(PLAYER.flySpeed);
    stepPlayer(a,{...input,forward:1,yaw:Math.PI/2,flying:true},1,()=>false);
    expect(a.position.x).toBeCloseTo(-PLAYER.flySpeed);
  });
  it("stops at walls even for large displacement",()=>{
    const p=createPlayer({x:0,y:2.12,z:0});
    stepPlayer(p,{...input,right:1},1,()=>false);
    const q=createPlayer({x:0,y:2.12,z:0});
    stepPlayer(q,{...input,right:1},1,(x)=>x===2);
    expect(q.position.x).toBeLessThan(1.5);
  });
});

describe("stances and impacts",()=>{
  it("keeps feet fixed when crouching and blocks standing under a ceiling",()=>{
    const p=createPlayer({x:0,y:2.12,z:0});
    stepPlayer(p,{...input,stance:"crouching"},1/60,floor);
    expect(p.eyeHeight).toBe(PLAYER.crouchEye);
    const ceiling=(x:number,y:number,z:number)=>floor(x,y,z)||y===3;
    p.position.y=1.9;
    stepPlayer(p,{...input,stance:"standing"},1/60,ceiling);
    expect(p.eyeHeight).toBe(PLAYER.crouchEye);
  });
  it("applies damage on a high speed landing",()=>{
    const p=createPlayer({x:0,y:2.2,z:0});p.velocity.y=-30;
    for(let i=0;i<5;i++)stepPlayer(p,input,1/60,floor);
    expect(p.health).toBeLessThan(100);
  });
});
