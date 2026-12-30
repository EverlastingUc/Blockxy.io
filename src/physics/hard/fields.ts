import { add,subtract,scale,length,normalize,type Vec3 } from "../kinematics";
export const dot=(a:Vec3,b:Vec3):number=>a.x*b.x+a.y*b.y+a.z*b.z;
export const cross=(a:Vec3,b:Vec3):Vec3=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
/** Snell's law, returns undefined for total internal reflection. Normal points into incident medium. */
export function refract(direction:Vec3,normal:Vec3,incident:number,transmitted:number):Vec3|undefined{
  const d=normalize(direction),n=normalize(normal),eta=incident/transmitted,c=-dot(d,n),k=1-eta*eta*(1-c*c);
  return k<0?undefined:normalize(add(scale(d,eta),scale(n,eta*c-Math.sqrt(k))));
}
export const transmittance=(distance:number,extinction:number):number=>Math.exp(-Math.max(0,distance)*Math.max(0,extinction));
export const rayleigh=(wavelengthNm:number):number=>(550/Math.max(1,wavelengthNm))**4;
export function indirectLight(samples:readonly number[],albedo:number):number{
  return samples.length?Math.max(0,Math.min(1,albedo))*samples.reduce((a,b)=>a+Math.max(0,b),0)/samples.length:0;
}
export const dopplerRatio=(listenerToward:number,sourceToward:number,speed=343):number=>
  (speed+Math.max(-.8*speed,Math.min(.8*speed,listenerToward)))/(speed-Math.max(-.8*speed,Math.min(.8*speed,sourceToward)));
export const echoDelay=(distance:number,speed=343):number=>2*Math.max(0,distance)/speed;
export const reverberationTime=(volume:number,absorptionArea:number):number=>.161*Math.max(0,volume)/Math.max(.01,absorptionArea);
export function occlusion(from:Vec3,to:Vec3,solid:(p:Vec3)=>boolean):number{
  const delta=subtract(to,from),steps=Math.min(128,Math.max(1,Math.ceil(length(delta)*2)));
  let blocked=0;for(let i=1;i<steps;i++)if(solid(add(from,scale(delta,i/steps))))blocked++;
  return Math.min(1,blocked/Math.max(1,steps-1)*3);
}
export const resonance=(frequency:number,natural:number,damping:number):number=>{
  const ratio=frequency/Math.max(.001,natural);
  return 1/Math.max(.001,Math.hypot(1-ratio*ratio,2*damping*ratio));
};
export const airForce=(density:number,speed:number,area:number,coefficient:number):number=>.5*density*speed**2*area*coefficient;
export const lorentzForce=(charge:number,velocity:Vec3,electric:Vec3,magnetic:Vec3):Vec3=>scale(add(electric,cross(velocity,magnetic)),charge);
export function seriesCircuit(voltage:number,resistors:readonly number[]){
  if(!resistors.length||resistors.some(r=>!Number.isFinite(r)||r<=0))throw new RangeError("Positive resistance required");
  const resistance=resistors.reduce((a,b)=>a+b,0),current=voltage/resistance;
  return {current,resistance,power:resistors.map(r=>current**2*r)};
}
export interface GravityBody {mass:number;position:Vec3;velocity:Vec3}
export function gravityAt(point:Vec3,bodies:readonly GravityBody[],G=1,softening=.1):Vec3{
  return bodies.reduce((a,b)=>{
    const delta=subtract(b.position,point),r2=dot(delta,delta)+softening**2;
    return add(a,scale(delta,G*b.mass/r2**1.5));
  },{x:0,y:0,z:0});
}
/** Kick-drift-kick, simultaneous accelerations; softened game-scale gravity. */
export function orbitStep(bodies:GravityBody[],dt:number,G=1,softening=.1):void{
  if(bodies.length>128)throw new RangeError("Gravity lab limited to 128 bodies");
  const kick=()=>{const acceleration=bodies.map(b=>gravityAt(b.position,bodies,G,softening));
    bodies.forEach((b,i)=>{b.velocity=add(b.velocity,scale(acceleration[i],dt/2));});};
  kick();for(const b of bodies)b.position=add(b.position,scale(b.velocity,dt));kick();
}
export const tidalAcceleration=(a:Vec3,b:Vec3,bodies:readonly GravityBody[],G=1):Vec3=>subtract(gravityAt(b,bodies,G),gravityAt(a,bodies,G));
export function lorentzFactor(speed:number,c=299792458):number{
  if(!Number.isFinite(speed)||speed<0||!Number.isFinite(c)||c<=0||speed>=c)throw new RangeError("Speed must be below light speed");
  return 1/Math.sqrt(1-(speed/c)**2);
}
export const properTime=(elapsed:number,speed:number,c=299792458):number=>elapsed/lorentzFactor(speed,c);
export const relativisticMomentum=(mass:number,speed:number,c=299792458):number=>mass*speed*lorentzFactor(speed,c);
export const lensDeflection=(mass:number,impact:number,G=6.6743e-11,c=299792458):number=>4*G*mass/(Math.max(1e-9,impact)*c*c);
