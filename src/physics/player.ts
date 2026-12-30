import { gravityVelocity } from "./kinematics";
import type { Vec3 } from "./kinematics";
import type { MovementSurface } from "./terrain";
import { fluidDrag, buoyantAcceleration, FLUID } from "./fluids";

export const PLAYER = Object.freeze({
  radius: 0.3, eyeHeight: 1.62, headMargin: 0.1, gravity: 22,
  terminalSpeed: 45, jumpSpeed: 8, walkSpeed: 5, sprintSpeed: 13,
  flySpeed: 8, jumpBuffer: 0.1, coyoteTime: 0.1, crouchEye: 1.05, crawlEye: 0.55,
});
export interface PlayerState {
  position: Vec3;
  velocity: Vec3;
  grounded: boolean;
  coyote: number;
  jumpBuffer: number;
  eyeHeight: number;
  health: number;
  landingSpeed: number;
  swimming: boolean;
  sliding: boolean;
}
export interface PlayerInput {
  forward: number; right: number; vertical: number; yaw: number;
  glide?: boolean; slide?: boolean;
  sprint: boolean; jumpPressed: boolean; flying: boolean; stance?: "standing" | "crouching" | "crawling";
}
export type SolidAt = (x: number, y: number, z: number) => boolean;
export function createPlayer(position: Vec3): PlayerState {
  return { position: { ...position }, velocity: { x: 0, y: 0, z: 0 }, grounded: false, coyote: 0, jumpBuffer: 0, eyeHeight: PLAYER.eyeHeight, health: 100, landingSpeed: 0, swimming: false, sliding: false };
}
/** Camera position is the eye; voxel coordinates denote block centers. */
export function overlapsSolid(p: Vec3, solid: SolidAt, eyeHeight: number = PLAYER.eyeHeight): boolean {
  const minX = Math.floor(p.x-PLAYER.radius+0.5), maxX = Math.floor(p.x+PLAYER.radius+0.5-1e-7);
  const minY = Math.floor(p.y-eyeHeight+0.5+1e-7), maxY = Math.floor(p.y+PLAYER.headMargin+0.5-1e-7);
  const minZ = Math.floor(p.z-PLAYER.radius+0.5), maxZ = Math.floor(p.z+PLAYER.radius+0.5-1e-7);
  for (let x=minX;x<=maxX;x++) for (let y=minY;y<=maxY;y++) for (let z=minZ;z<=maxZ;z++) {
    if (solid(x,y,z)) return true;
  }
  return false;
}
export function stepPlayer(state: PlayerState, input: PlayerInput, dt: number, solid: SolidAt, surface?: MovementSurface): void {
  const wasGrounded = state.grounded;
  state.landingSpeed = 0;
  state.swimming=!!surface?.liquid&&!input.flying;
  state.sliding=!!input.slide&&wasGrounded&&!input.flying&&!state.swimming&&Math.hypot(state.velocity.x,state.velocity.z)>4;
  if(surface?.platformDelta&&wasGrounded&&!input.flying){
    const moved={x:state.position.x+surface.platformDelta.x,y:state.position.y+surface.platformDelta.y,z:state.position.z+surface.platformDelta.z};
    if(!overlapsSolid(moved,solid,state.eyeHeight))state.position=moved;
  }
  const desiredEye = input.flying ? PLAYER.eyeHeight : input.stance === "crawling" ? PLAYER.crawlEye
    : input.stance === "crouching" ? PLAYER.crouchEye : PLAYER.eyeHeight;
  if (desiredEye !== state.eyeHeight) {
    const candidate={ ...state.position, y: state.position.y+desiredEye-state.eyeHeight };
    if (input.flying || !overlapsSolid(candidate,solid,desiredEye)) {
      state.position=candidate; state.eyeHeight=desiredEye;
    }
  }
  const magnitude = Math.max(1, Math.hypot(input.forward, input.right));
  const forward = input.forward/magnitude, right = input.right/magnitude;
  const speed = input.flying ? PLAYER.flySpeed : state.swimming ? 3.2 : state.eyeHeight === PLAYER.crawlEye ? 1.5
    : state.eyeHeight === PLAYER.crouchEye ? 2.5 : input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  // Three.js camera looks down -Z at yaw zero.
  const targetX = (-Math.sin(input.yaw)*forward + Math.cos(input.yaw)*right)*speed+(wasGrounded&&!input.flying?(surface?.conveyor?.x??0):0);
  const targetZ = (-Math.cos(input.yaw)*forward - Math.sin(input.yaw)*right)*speed+(wasGrounded&&!input.flying?(surface?.conveyor?.z??0):0);
  const dx = targetX-state.velocity.x, dz = targetZ-state.velocity.z;
  const change = Math.hypot(dx,dz);
  const rate = input.flying ? 100 : state.grounded ? (forward || right ? 45 : 55) : 18;
  const traction = state.sliding?.08:surface?.traction??1;
  const blend = change ? Math.min(1,rate*traction*dt/change) : 0;
  state.velocity.x += dx*blend;
  state.velocity.z += dz*blend;
  if (input.flying) {
    state.velocity.y = input.vertical*speed;
    state.grounded = false; state.coyote = 0; state.jumpBuffer = 0;
  } else {
    state.coyote = state.grounded ? PLAYER.coyoteTime : Math.max(0,state.coyote-dt);
    state.jumpBuffer = input.jumpPressed ? PLAYER.jumpBuffer : Math.max(0,state.jumpBuffer-dt);
    if (state.jumpBuffer > 0 && state.coyote > 0) {
      state.velocity.y = PLAYER.jumpSpeed;
      state.grounded = false; state.coyote = 0; state.jumpBuffer = 0;
    }
    if(state.swimming&&surface?.liquid){
      const properties=FLUID[surface.liquid];
      state.velocity.y += (buoyantAcceleration(properties.density,1050,surface.submerged??1,PLAYER.gravity)-PLAYER.gravity+input.vertical*24)*dt;
      state.velocity=fluidDrag(state.velocity,surface.current??{x:0,y:0,z:0},properties.viscosity*2,dt);
      state.velocity.y=Math.max(-4,Math.min(4,state.velocity.y));
      state.jumpBuffer=0;state.coyote=0;
      if(surface.liquid==="lava")state.health=Math.max(0,state.health-20*dt);
    }else if(surface?.climbable){
      state.velocity.y=(input.vertical||input.forward)*3;state.jumpBuffer=0;state.coyote=0;
    }else{
      state.velocity.y = gravityVelocity(state.velocity.y, input.glide&&state.velocity.y<0?4:PLAYER.gravity, input.glide?4:PLAYER.terminalSpeed, dt);
      if(!wasGrounded&&surface){
        const drag=1/(1+.012*Math.hypot(state.velocity.x,state.velocity.z)*dt);
        state.velocity.x*=drag;state.velocity.z*=drag;
      }
    }
  }
  // Small axis-separated increments prevent tunneling through single blocks.
  for (const axis of ["x","z","y"] as const) {
    const distance = state.velocity[axis]*dt;
    const steps = Math.max(1,Math.ceil(Math.abs(distance)/0.2));
    if (axis === "y" && !input.flying) state.grounded = false;
    for (let i=0;i<steps;i++) {
      const next = { ...state.position, [axis]: state.position[axis]+distance/steps };
      const rampHeight=surface?.rampHeight?.(next.x,next.z);
      if(!input.flying&&axis!=="y"&&wasGrounded&&rampHeight!==undefined){
        const diff=rampHeight-(state.position.y-state.eyeHeight);
        if(Math.abs(diff)<=.35)next.y=rampHeight+state.eyeHeight;
      }
      const supportHeight=rampHeight===undefined?surface?.platformHeight:Math.max(rampHeight,surface?.platformHeight??-Infinity);
      if(!input.flying&&axis==="y"&&distance<0&&supportHeight!==undefined&&
          state.position.y-state.eyeHeight>=supportHeight-1e-5&&next.y-state.eyeHeight<=supportHeight){
        state.position.y=supportHeight+state.eyeHeight;state.velocity.y=0;state.grounded=true;break;
      }
      if (!input.flying && overlapsSolid(next,solid,state.eyeHeight)) {
        // Stair-step motion across block terrain, only when grounded and not gliding/swimming.
        if(axis!=="y"&&wasGrounded&&!state.swimming&&surface&&distance!==0){
          const raised={...next,y:next.y+1.001};
          const clearance={...state.position,y:state.position.y+1.001};
          if(!overlapsSolid(clearance,solid,state.eyeHeight)&&!overlapsSolid(raised,solid,state.eyeHeight)){
            state.position=raised;continue;
          }
        }
        // Find the contact boundary within this substep.
        let low = 0, high = 1;
        for (let n=0;n<12;n++) {
          const mid=(low+high)/2;
          const probe={ ...state.position, [axis]: state.position[axis]+distance/steps*mid };
          if (overlapsSolid(probe,solid,state.eyeHeight)) high=mid; else low=mid;
        }
        state.position[axis] += distance/steps*low;
        if (axis === "y" && distance < 0) {
          if (!wasGrounded) {
            state.landingSpeed = -state.velocity.y;
            state.health = Math.max(0,state.health-Math.max(0,state.landingSpeed-15)*3);
          }
          state.grounded = true;
        }
        state.velocity[axis] = 0;
        break;
      }
      state.position = next;
    }
  }
}

/** External velocity change, retained while the controller decelerates toward input. */
export function knockback(state: PlayerState, deltaVelocity: Vec3): void {
  state.velocity.x+=deltaVelocity.x; state.velocity.y+=deltaVelocity.y; state.velocity.z+=deltaVelocity.z;
  if (deltaVelocity.y>0) state.grounded=false;
}
