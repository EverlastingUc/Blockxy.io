import { gravityVelocity } from "./kinematics";
import type { Vec3 } from "./kinematics";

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
}
export interface PlayerInput {
  forward: number; right: number; vertical: number; yaw: number;
  sprint: boolean; jumpPressed: boolean; flying: boolean; stance?: "standing" | "crouching" | "crawling";
}
export type SolidAt = (x: number, y: number, z: number) => boolean;
export function createPlayer(position: Vec3): PlayerState {
  return { position: { ...position }, velocity: { x: 0, y: 0, z: 0 }, grounded: false, coyote: 0, jumpBuffer: 0, eyeHeight: PLAYER.eyeHeight, health: 100, landingSpeed: 0 };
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
export function stepPlayer(state: PlayerState, input: PlayerInput, dt: number, solid: SolidAt): void {
  const wasGrounded = state.grounded;
  state.landingSpeed = 0;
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
  const speed = input.flying ? PLAYER.flySpeed : state.eyeHeight === PLAYER.crawlEye ? 1.5
    : state.eyeHeight === PLAYER.crouchEye ? 2.5 : input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  // Three.js camera looks down -Z at yaw zero.
  const targetX = (-Math.sin(input.yaw)*forward + Math.cos(input.yaw)*right)*speed;
  const targetZ = (-Math.cos(input.yaw)*forward - Math.sin(input.yaw)*right)*speed;
  const dx = targetX-state.velocity.x, dz = targetZ-state.velocity.z;
  const change = Math.hypot(dx,dz);
  const rate = input.flying ? 100 : state.grounded ? (forward || right ? 45 : 55) : 18;
  const blend = change ? Math.min(1,rate*dt/change) : 0;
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
    state.velocity.y = gravityVelocity(state.velocity.y, PLAYER.gravity, PLAYER.terminalSpeed, dt);
  }
  // Small axis-separated increments prevent tunneling through single blocks.
  for (const axis of ["x","z","y"] as const) {
    const distance = state.velocity[axis]*dt;
    const steps = Math.max(1,Math.ceil(Math.abs(distance)/0.2));
    if (axis === "y" && !input.flying) state.grounded = false;
    for (let i=0;i<steps;i++) {
      const next = { ...state.position, [axis]: state.position[axis]+distance/steps };
      if (!input.flying && overlapsSolid(next,solid,state.eyeHeight)) {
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
