/** SI-style game units. One voxel is one world unit. */
export interface Vec3 { x: number; y: number; z: number }
export const ZERO: Readonly<Vec3> = Object.freeze({ x: 0, y: 0, z: 0 });
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x+b.x, y: a.y+b.y, z: a.z+b.z });
export const subtract = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x-b.x, y: a.y-b.y, z: a.z-b.z });
export const scale = (a: Vec3, n: number): Vec3 => ({ x: a.x*n, y: a.y*n, z: a.z*n });
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const normalize = (a: Vec3): Vec3 => length(a) ? scale(a, 1/length(a)) : { ...ZERO };
export const momentum = (mass: number, velocity: Vec3): Vec3 => scale(velocity, mass);
export const weight = (mass: number, gravity: number): number => mass * gravity;
export const kineticEnergy = (mass: number, velocity: Vec3): number => 0.5 * mass * length(velocity)**2;
export const density = (mass: number, volume: number): number => {
  if (!(volume > 0)) throw new RangeError("Volume must be positive");
  return mass / volume;
};
export interface Body {
  kind: "static" | "kinematic" | "dynamic";
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  mass: number;
}
export function applyImpulse(body: Body, impulse: Vec3): void {
  if (body.kind !== "dynamic") return;
  if (!(body.mass > 0)) throw new RangeError("Dynamic mass must be positive");
  body.velocity = add(body.velocity, scale(impulse, 1/body.mass));
}
/** Semi-implicit Euler integration. Static and kinematic bodies ignore forces. */
export function integrateBody(body: Body, force: Vec3, dt: number): void {
  if (body.kind === "static") return;
  if (body.kind === "dynamic") {
    if (!(body.mass > 0)) throw new RangeError("Dynamic mass must be positive");
    body.velocity = add(body.velocity, scale(force, dt/body.mass));
  }
  body.position = add(body.position, scale(body.velocity, dt));
}
export const acceleration = (before: Vec3, after: Vec3, dt: number): Vec3 => {
  if (!(dt > 0)) throw new RangeError("Time interval must be positive");
  return scale(subtract(after, before), 1/dt);
};
export function approach(current: number, target: number, amount: number): number {
  return current < target ? Math.min(target, current+amount) : Math.max(target, current-amount);
}
/** Friction decelerates along the horizontal plane without reversing direction. */
export function applyFriction(velocity: Vec3, coefficient: number, gravity: number, dt: number): Vec3 {
  const speed = Math.hypot(velocity.x, velocity.z);
  const ratio = speed ? Math.max(0, speed-coefficient*gravity*dt)/speed : 0;
  return { x: velocity.x*ratio, y: velocity.y, z: velocity.z*ratio };
}
export function gravityVelocity(v: number, gravity: number, terminal: number, dt: number): number {
  return Math.max(-terminal, v-gravity*dt);
}
export class FixedClock {
  private accumulator = 0;
  constructor(readonly step = 1/60, readonly maxSteps = 5) {
    if (!(step > 0) || !Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError("Invalid clock settings");
  }
  reset(): void { this.accumulator = 0; }
  advance(elapsed: number, tick: (dt: number) => void): number {
    if (!Number.isFinite(elapsed) || elapsed < 0) return this.accumulator / this.step;
    this.accumulator += Math.min(elapsed, this.step*this.maxSteps);
    let count = 0;
    while (this.accumulator + 1e-10 >= this.step && count < this.maxSteps) {
      tick(this.step);
      this.accumulator = Math.max(0, this.accumulator-this.step);
      count++;
    }
    return this.accumulator/this.step;
  }
}
