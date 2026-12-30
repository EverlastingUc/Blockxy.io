import { beforeAll, describe, expect, it } from "vitest";
import { MechanicsWorld, initMechanics, torque, centerOfMass, boxInertia, springForce, leverForce, quadraticDrag } from "./mechanics";
import { MovingPlatform, RampSurface } from "./terrain";
import { createPlayer, stepPlayer, type PlayerInput } from "./player";
import { FireSimulator, propagateLight, cycleWeather } from "./weather";
import { CameraInertia } from "../camera/motion";
import { attenuation, surfaceSound } from "../audio/spatial";
import { BlockId } from "../world/registry";
import { VoxelWorld } from "../world/world";
import { collisionMesh, convexHull } from "../geometry/collision";
const p=(x=0,y=0,z=0)=>({x,y,z});
const input:PlayerInput={forward:0,right:0,vertical:0,yaw:0,sprint:false,jumpPressed:false,flying:false};
const floor=(x:number,y:number)=>Number.isFinite(x)&&y===0;
describe("medium movement and environment",()=>{
  it("climbs, glides and dives",()=>{
    const a=createPlayer(p(0,10));stepPlayer(a,{...input,vertical:1},1/60,()=>false,{traction:1,climbable:true});expect(a.velocity.y).toBe(3);
    a.velocity.y=-20;stepPlayer(a,{...input,glide:true},1/60,()=>false,{traction:1});expect(a.velocity.y).toBeGreaterThanOrEqual(-4);
    const b=createPlayer(p(0,10));stepPlayer(b,{...input,vertical:-1},1/60,()=>false,{traction:1,liquid:"water",submerged:1});
    expect(b.swimming).toBe(true);expect(b.velocity.y).toBeLessThan(0);
  });
  it("carries a grounded player on a moving deck and conveyor",()=>{
    const deck=new MovingPlatform(p(0,1));const a=createPlayer(p(0,2.77));a.grounded=true;
    deck.advance(.1);expect(deck.supports(a.position,a.eyeHeight)).toBe(true);
    stepPlayer(a,input,1/60,()=>false,{traction:1,platformDelta:deck.delta,platformHeight:1.15});
    expect(a.position.x).toBeCloseTo(deck.delta.x);expect(a.grounded).toBe(true);
    const b=createPlayer(p(0,2.12));b.grounded=true;
    for(let i=0;i<30;i++)stepPlayer(b,input,1/60,floor,{traction:1,conveyor:p(2)});
    expect(b.position.x).toBeGreaterThan(.5);expect(b.velocity.x).toBeLessThanOrEqual(2);
  });
  it("retains momentum on ice and steps over one-block obstacles",()=>{
    const a=createPlayer(p(0,2.12));a.velocity.x=5;a.grounded=true;
    stepPlayer(a,input,1/60,floor,{traction:.12});expect(a.velocity.x).toBeGreaterThan(4);
    const b=createPlayer(p(0,2.12));b.grounded=true;
    for(let i=0;i<30;i++)stepPlayer(b,{...input,right:1},1/60,(x,y)=>y===0||(x===1&&y===1),{traction:1});
    expect(b.position.x).toBeGreaterThan(1);
  });
  it("walks smoothly up a continuous ramp with a generated collision mesh",()=>{
    const ramp=new RampSurface(p(0,.5),4,2);
    const player=createPlayer(p(.1,2.17));player.grounded=true;
    for(let i=0;i<40;i++)stepPlayer(player,{...input,right:1},1/60,()=>false,{traction:1,rampHeight:(x,z)=>ramp.heightAt(x,z)});
    expect(player.position.x).toBeGreaterThan(2);
    expect(player.position.y-player.eyeHeight).toBeCloseTo(ramp.heightAt(player.position.x,player.position.z)!,2);
    expect(ramp.geometry().indices).toHaveLength(24);
  });
  it("propagates and extinguishes fire, and attenuates light by material",()=>{
    const w=new VoxelWorld(),fire=new FireSimulator(w);
    w.setBlock(p(),BlockId.Fire);w.setBlock(p(1),BlockId.OakPlanks);
    fire.step(false);fire.step(false);fire.step(false);expect(w.getBlock(p(1))).toBe(BlockId.Fire);
    fire.step(true);expect(fire.burning).toHaveLength(0);
    const lights=propagateLight(p(),5,q=>q.x===1?3:0);
    expect(lights.get("1,0,0")).toBe(1);expect(lights.get("-1,0,0")).toBe(4);
    expect(cycleWeather("hail")).toBe("storm");expect(cycleWeather("storm")).toBe("clear");
  });
  it("smooths camera inertia and computes audio attenuation",()=>{
    const c=new CameraInertia();c.update(p(),.1);
    expect(c.update(p(10),.01).x).toBeLessThan(10);
    expect(attenuation(10)).toBeCloseTo(.1);expect(surfaceSound(BlockId.OakLog)).toBe("wood");
  });
});

describe("rigid mechanics and geometry",()=>{
  beforeAll(async()=>{await initMechanics();});
  it("computes mechanical quantities",()=>{
    expect(torque(p(1),p(0,2))).toEqual(p(0,0,2));
    expect(centerOfMass([{position:p(),mass:1},{position:p(4),mass:3}]).x).toBe(3);
    expect(boxInertia(12,p(1,1,1)).x).toBe(2);
    expect(springForce(p(2),p(1),3,2).x).toBe(-8);
    expect(leverForce(10,2,4)).toBe(5);expect(quadraticDrag(p(10),1,.1).x).toBe(5);
  });
  it("simulates rigid contacts and stacking with Rapier",()=>{
    const m=new MechanicsWorld();
    try{
      const a=m.spawn(p(0,2)),b=m.spawn(p(0,3.1)),ball=m.spawn(p(2,2),"ball");
      ball.body.applyImpulse(p(0,0,1),true);
      for(let i=0;i<180;i++)m.step(1/60,(_x,y)=>y===0);
      expect(a.body.translation().y).toBeGreaterThan(.8);
      expect(b.body.translation().y).toBeGreaterThan(a.body.translation().y+.6);
      expect(Number.isFinite(ball.body.translation().z)).toBe(true);
    }finally{m.dispose();}
  });
  it("constructs hinges, springs, levers and validated collision geometry",()=>{
    const m=new MechanicsWorld();
    try{
      const a=m.anchor(p(0,4)),b=m.spawn(p(0,2));
      expect(m.spring(a,b.body,1,20,2)).toBeDefined();
      const lever=m.lever(p(3,4),p(3,3),p(0,0,1));
      expect(lever.body.isDynamic()).toBe(true);
      const ramp=new RampSurface(p(0,0));m.addStaticMesh(ramp,ramp.geometry());
      expect(collisionMesh({positions:new Float32Array([0,0,0,1,0,0,0,1,0]),indices:new Uint32Array([0,1,2])})).toBeDefined();
      expect(()=>convexHull(new Float32Array(3))).toThrow();
    }finally{m.dispose();}
  });
});
