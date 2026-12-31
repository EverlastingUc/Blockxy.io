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
  // Sweep a small camera volume so the near plane clears corners and edges.
  const radius=.16,step=.08;
  for (let d=step;d<=distance+1e-6;d+=step) {
    const p={x:eye.x+direction.x*d,y:eye.y+direction.y*d,z:eye.z+direction.z*d};
    for(const x of [-radius,radius])for(const y of [-radius,radius])for(const z of [-radius,radius]){
      if(solid(Math.floor(p.x+x+.5),Math.floor(p.y+y+.5),Math.floor(p.z+z+.5)))return Math.max(0,d-step);
    }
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
