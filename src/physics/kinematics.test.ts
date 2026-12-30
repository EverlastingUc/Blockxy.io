import { describe, expect, it } from "vitest";
import { applyFriction, applyImpulse, density, FixedClock, gravityVelocity, integrateBody, kineticEnergy, momentum, normalize, weight, type Body } from "./kinematics";
import { angularStep, nextWeather, rebound } from "./environment";

describe("kinematics", () => {
  it("runs equal fixed ticks at different render rates", () => {
    const run=(frames:number)=>{const clock=new FixedClock();let ticks=0;for(let i=0;i<frames;i++)clock.advance(1/frames,()=>ticks++);return ticks;};
    expect(run(30)).toBe(60);expect(run(144)).toBe(60);
  });
  it("bounds catch-up work and ignores invalid elapsed time", () => {
    const clock=new FixedClock(0.01,3);let ticks=0;
    clock.advance(10,()=>ticks++);clock.advance(NaN,()=>ticks++);expect(ticks).toBe(3);
    expect(()=>new FixedClock(0)).toThrow();
  });
  it("calculates physical quantities and limits drag-like friction", () => {
    expect(normalize({x:0,y:0,z:0})).toEqual({x:0,y:0,z:0});
    expect(momentum(2,{x:3,y:0,z:0}).x).toBe(6);
    expect(weight(2,9.81)).toBeCloseTo(19.62);
    expect(kineticEnergy(2,{x:3,y:0,z:0})).toBe(9);
    expect(density(6,2)).toBe(3);expect(()=>density(1,0)).toThrow();
    expect(applyFriction({x:1,y:4,z:0},1,10,1)).toEqual({x:0,y:4,z:0});
    expect(gravityVelocity(-44,22,45,1)).toBe(-45);
  });
  it("integrates dynamic bodies and leaves static bodies fixed", () => {
    const body:Body={kind:"dynamic",position:{x:0,y:0,z:0},velocity:{x:0,y:0,z:0},angularVelocity:{x:0,y:0,z:0},mass:2};
    applyImpulse(body,{x:2,y:0,z:0});integrateBody(body,{x:2,y:0,z:0},1);
    expect(body.position.x).toBe(2);body.kind="static";
    integrateBody(body,{x:100,y:0,z:0},1);expect(body.position.x).toBe(2);
  });
  it("supports basic angular, bounce and weather parameters", () => {
    expect(angularStep({x:0,y:1,z:0},{x:0,y:2,z:0},.5).y).toBe(2);
    expect(rebound(-4,.5)).toBe(2);expect(nextWeather("rain")).toBe("snow");
  });
});
