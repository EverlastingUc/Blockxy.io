import type { Vec3 } from "./kinematics";

/** Simple game-grade environment state, without thermodynamic simulation. */
export type Precipitation = "clear" | "rain" | "snow";
export interface Environment { temperatureC: number; precipitation: Precipitation }
export const DEFAULT_ENVIRONMENT: Readonly<Environment> = Object.freeze({ temperatureC: 15, precipitation: "clear" });
export function nextWeather(weather: Precipitation): Precipitation {
  return weather === "clear" ? "rain" : weather === "rain" ? "snow" : "clear";
}
/** Constant angular acceleration, expressed in radians per second. */
export function angularStep(velocity: Vec3, acceleration: Vec3, dt: number): Vec3 {
  return { x: velocity.x+acceleration.x*dt, y: velocity.y+acceleration.y*dt, z: velocity.z+acceleration.z*dt };
}
export function rebound(normalSpeed: number, restitution: number): number {
  return normalSpeed < 0 ? -normalSpeed*Math.max(0,Math.min(1,restitution)) : normalSpeed;
}
