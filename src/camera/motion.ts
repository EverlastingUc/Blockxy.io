import type { Vec3 } from "../physics/kinematics";
import type { SolidAt } from "../physics/player";

export interface CameraEffects { offset: Vec3; roll: number; fov: number }
/** Visual-only motion. Never feed these offsets into player collision state. */
export class CameraMotion {
  private phase = 0;
  private amplitude = 0;
  private fov = 75;
  update(dt: number, speed: number, grounded: boolean, sprint: boolean): CameraEffects {
    const blend = 1-Math.exp(-12*dt);
    const target = grounded ? Math.min(1, Math.max(0,speed)/5) : 0;
    this.amplitude += (target-this.amplitude)*blend;
    this.phase = (this.phase+dt*(sprint?13:9))%(Math.PI*2);
    this.fov += ((sprint && speed>0 ? 81 : 75)-this.fov)*blend;
    return {
      offset: { x: Math.sin(this.phase)*0.018*this.amplitude, y: Math.sin(2*this.phase)*0.025*this.amplitude, z: 0 },
      roll: Math.sin(this.phase)*0.009*this.amplitude,
      fov: this.fov,
    };
  }
}
/** Shorten a third-person camera arm before it enters a solid voxel. */
export function cameraArmDistance(eye: Vec3, direction: Vec3, distance: number, solid: SolidAt): number {
  for (let d=0.1;d<=distance;d+=0.1) {
    const x=Math.floor(eye.x+direction.x*d+0.5);
    const y=Math.floor(eye.y+direction.y*d+0.5);
    const z=Math.floor(eye.z+direction.z*d+0.5);
    if (solid(x,y,z)) return Math.max(0,d-0.2);
  }
  return distance;
}

/** Inertia uses exponential response and resets when reduced motion is selected. */
export class CameraInertia {
  private position?:Vec3;
  reset():void {this.position=undefined;}
  update(target:Vec3,dt:number,rate=18):Vec3 {
    if(!this.position){this.position={...target};return {...target};}
    const t=1-Math.exp(-rate*Math.max(0,dt));
    for(const axis of ["x","y","z"] as const)this.position[axis]+=(target[axis]-this.position[axis])*t;
    return {...this.position};
  }
}
