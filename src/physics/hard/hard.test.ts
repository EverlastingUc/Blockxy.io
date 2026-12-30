import { describe,it,expect } from "vitest";
import { ShallowFluid } from "./fluids";
import { ConstraintBody,gearSpeed,pulley,stress,strain,structuralCollapse } from "./structures";
import { atmosphericPressure,blastImpulse,exchangeHeat,lightningPath,radiation,sedimentStep,seismicMotion,thermalStep } from "./environment";
import { airForce,dopplerRatio,echoDelay,gravityAt,indirectLight,lensDeflection,lorentzFactor,lorentzForce,occlusion,orbitStep,properTime,rayleigh,refract,relativisticMomentum,resonance,reverberationTime,seriesCircuit,tidalAcceleration,transmittance } from "./fields";
import { length } from "../kinematics";
const v=(x=0,y=0,z=0)=>({x,y,z});
describe("advanced shallow fluid",()=>{
  it("conserves fluid through waves, turbulence, displacement and shear-thinning",()=>{
    const f=new ShallowFluid(12,8,{gravity:9.81,density:1000,viscosity:.4,shearExponent:.6,tension:.15,evaporation:0,turbulence:.1});
    f.depth[3]=8;f.depth[4]=2;f.displace(4,.5);const initial=f.volume();
    for(let i=0;i<900;i++)f.step(1/60);
    expect(f.volume()).toBeCloseTo(initial,8);expect(Math.min(...f.depth)).toBeGreaterThanOrEqual(0);
    expect(f.depth.filter(n=>n>.005).length).toBeGreaterThan(10);expect(f.pressure(3)).toBeCloseTo(f.depth[3]*9810);
  });
  it("tracks evaporated mass and rejects invalid step sizes",()=>{
    const f=new ShallowFluid(2,1,{gravity:9.81,density:1000,viscosity:1,shearExponent:1,tension:0,evaporation:.1,turbulence:0});
    f.depth.fill(1);for(let i=0;i<100;i++)f.step(.01);
    expect(f.volume()+f.evaporated).toBeCloseTo(2,10);expect(f.evaporated).toBeCloseTo(.2);
    expect(()=>f.step(1)).toThrow();
  });
});
describe("structural mechanics",()=>{
  it("supports rope lengths and fixed particles",()=>{
    const b=new ConstraintBody();b.add(v(0,3),0);b.add(v(0,2));b.add(v(0,1));b.connect(0,1,1);b.connect(1,2,1);
    for(let i=0;i<240;i++)b.step(1/60);
    expect(b.particles[0].position).toEqual(v(0,3));expect(b.particles[2].position.y).toBeCloseTo(1,1);
  });
  it("models yielding and fracture",()=>{
    const b=new ConstraintBody();b.add(v(),0);b.add(v(1),1);
    const link=b.connect(0,1,1,.1,.8);b.particles[1].position.x=1.2;b.particles[1].previous.x=1.2;b.step(1/60,v(),-5);
    expect(link.rest).toBeGreaterThan(1);b.particles[1].position.x=4;b.step(1/60,v(),-5);expect(link.broken).toBe(true);
  });
  it("propagates failure from an overloaded support",()=>{
    const nodes=[{id:"a",mass:1,capacity:100,anchored:true,neighbors:["b"]},{id:"b",mass:1,capacity:2,anchored:false,neighbors:["a","c"]},{id:"c",mass:3,capacity:10,anchored:false,neighbors:["b"]}];
    expect(structuralCollapse(nodes)).toEqual(["b","c"]);nodes[1].capacity=10;expect(structuralCollapse(nodes)).toEqual([]);
    expect(gearSpeed(4,10,20)).toBe(-2);expect(pulley(20,2,3)).toEqual({effort:10,ropeTravel:6});
    expect(stress(10,2)).toBe(5);expect(strain(1.5,1)).toBe(.5);
  });
});
describe("thermal and terrain",()=>{
  it("conserves heat in insulated conduction and convection",()=>{
    const a={temperature:800,capacity:10,conductivity:3,fuel:0},b={temperature:300,capacity:20,conductivity:2,fuel:0};
    exchangeHeat(a,b,30,5);expect(a.temperature).toBeCloseTo(b.temperature);expect(a.temperature*10+b.temperature*20).toBeCloseTo(14000);
    expect(radiation(300,300)).toBe(0);expect(radiation(400,300)).toBeGreaterThan(0);
  });
  it("burns fuel when hot and oxygen is present",()=>{
    const c={temperature:600,capacity:100,conductivity:3,fuel:1};expect(thermalStep(c,295,.1,0)).toBe(0);
    expect(thermalStep(c,295,.1,1)).toBeGreaterThan(0);expect(c.fuel).toBeLessThan(1);
  });
  it("conserves sediment and lowers the peak",()=>{
    const heights=Float64Array.from([0,0,0,0,5,0,0,0,0]),water=new Float64Array(9);water.fill(.2);
    for(let i=0;i<100;i++)sedimentStep(heights,3,water,.2,.1);
    expect(heights.reduce((a,b)=>a+b)).toBeCloseTo(5,9);expect(heights[4]).toBeLessThan(1.5);expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
  });
  it("bounds blast, seismic and pressure, produces reproducible lightning",()=>{
    expect(blastImpulse(v(),v(1),2,4)).toEqual(v(1));expect(blastImpulse(v(),v(3),2,4)).toEqual(v());
    expect(Math.abs(seismicMotion(5,25,1))).toBeLessThan(1e-7);expect(atmosphericPressure(8434)).toBeCloseTo(101325/Math.E);
    const p=lightningPath(v(0,5),v(),7);expect(p).toEqual(lightningPath(v(0,5),v(),7));expect(p[0]).toEqual(v(0,5));expect(p.at(-1)!.y).toBe(0);
  });
});
describe("optical, acoustic and experimental fields",()=>{
  it("applies Snell refraction and total internal reflection",()=>{
    const d=refract(v(.6,-.8),v(0,1),1,1.5)!;
    expect(d.x).toBeCloseTo(.4);expect(length(d)).toBeCloseTo(1);expect(refract(v(.8,-.6),v(0,1),1.5,1)).toBeUndefined();
    expect(transmittance(3,1)).toBeLessThan(transmittance(2,1));expect(rayleigh(450)).toBeGreaterThan(rayleigh(650));expect(indirectLight([1,0],.6)).toBeCloseTo(.3);
  });
  it("models acoustic propagation and resonance",()=>{
    expect(dopplerRatio(5,0)).toBeGreaterThan(1);expect(dopplerRatio(0,0)).toBe(1);
    expect(echoDelay(10,1480)).toBeLessThan(echoDelay(10));expect(reverberationTime(100,20)).toBeCloseTo(.805);
    expect(occlusion(v(),v(5),p=>p.x>1&&p.x<4)).toBeGreaterThan(.5);expect(occlusion(v(),v(5),()=>false)).toBe(0);
    expect(resonance(1,1,.1)).toBeGreaterThan(resonance(2,1,.1));
  });
  it("computes aerodynamic, electromagnetic and circuit forces",()=>{
    expect(airForce(1.2,10,2,.5)).toBe(60);expect(lorentzForce(2,v(1),v(),v(0,1))).toEqual(v(0,0,2));
    const c=seriesCircuit(12,[4,8]);expect(c.current).toBe(1);expect(c.power).toEqual([4,8]);expect(()=>seriesCircuit(5,[0])).toThrow();
  });
  it("preserves symmetric momentum in an n-body orbit",()=>{
    const b=[{mass:1,position:v(-1),velocity:v(0,0,-.35)},{mass:1,position:v(1),velocity:v(0,0,.35)}];
    for(let i=0;i<600;i++)orbitStep(b,1/120);
    expect(b[0].position.x+b[1].position.x).toBeCloseTo(0,10);expect(b[0].velocity.z+b[1].velocity.z).toBeCloseTo(0,10);
    expect(length(b[0].position)).toBeGreaterThan(.5);expect(gravityAt(v(0,2),b).y).toBeLessThan(0);
    expect(length(tidalAcceleration(v(0,2),v(0,3),b))).toBeGreaterThan(0);
  });
  it("returns relativistic quantities only for sub-light motion",()=>{
    expect(lorentzFactor(.6,1)).toBeCloseTo(1.25);expect(properTime(10,.6,1)).toBeCloseTo(8);expect(relativisticMomentum(2,.6,1)).toBeCloseTo(1.5);
    expect(()=>lorentzFactor(1,1)).toThrow();expect(lensDeflection(2,2,1,1)).toBe(4);
  });
});
