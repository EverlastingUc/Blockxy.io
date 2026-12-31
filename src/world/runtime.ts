import { BlockId as B, getBlockDefinition } from "./registry";
import type { VoxelWorld } from "./world";
import type { Vec3 } from "../physics/kinematics";
import { voxelAt } from "../physics/terrain";
import { isSolid } from "../physics/fluids";
import type { PlayerState } from "../physics/player";
const key = (p: Vec3) => [p.x, p.y, p.z].join(",");
const offsets = [
  [0, 0, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
export interface Drop {
  uid: number;
  id: B;
  p: Vec3;
  age: number;
  vy: number;
}
export interface RuntimeSave {
  faces: [string, number][];
  items: [B, number][];
  drops: Drop[];
  time: number;
}
export const item = (id: B) =>
  Number.isInteger(id) &&
  id > 0 &&
  id <= B.Fire &&
  id !== B.FlowingWater &&
  id !== B.FlowingLava;
export const validPoint = (p: Vec3) =>
  p && [p.x, p.y, p.z].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6);
export function validateRuntime(r: RuntimeSave) {
  if (
    !r ||
    !Number.isFinite(r.time) ||
    !Array.isArray(r.items) ||
    !Array.isArray(r.faces) ||
    !Array.isArray(r.drops) ||
    r.drops.length > 256 ||
    r.items.some(
      ([id, n]) => !item(id) || !Number.isInteger(n) || n < 1 || n > 99,
    ) ||
    r.faces.some(
      ([k, n]) =>
        !/^(-?\d+,){2}-?\d+$/.test(k) || !Number.isInteger(n) || n < 0 || n > 3,
    ) ||
    r.drops.some(
      (d) =>
        !validPoint(d.p) ||
        !item(d.id) ||
        !Number.isSafeInteger(d.uid) ||
        d.uid < 1 ||
        !Number.isFinite(d.vy) ||
        !Number.isFinite(d.age) ||
        d.age < 0,
    ) ||
    new Set(r.drops.map((d) => d.uid)).size !== r.drops.length
  )
    throw Error("Invalid runtime data");
  return r;
}
export function intersects(p: Vec3, player: PlayerState) {
  const eye = player.position;
  return (
    Math.abs(eye.x - p.x) < 0.8 &&
    Math.abs(eye.z - p.z) < 0.8 &&
    p.y + 0.5 > eye.y - player.eyeHeight + 1e-5 &&
    p.y - 0.5 < eye.y + 0.1
  );
}
export class Runtime {
  faces = new Map<string, number>();
  items = new Map<B, number>();
  drops = new Map<number, Drop>();
  time = 0;
  private next = 1;
  private pending = new Map<string, Vec3>();
  private ticks = 0;
  private mining = "";
  progress = 0;
  constructor(private world: VoxelWorld) {
    world.onChange(({ position: p }) => {
      this.faces.delete(key(p));
      for (const [x, y, z] of offsets) {
        const q = { x: p.x + x, y: p.y + y, z: p.z + z };
        if (world.isLoaded(q)) this.pending.set(key(q), q);
      }
    });
  }
  save(): RuntimeSave {
    return {
      faces: [...this.faces],
      items: [...this.items],
      drops: structuredClone([...this.drops.values()]),
      time: this.time,
    };
  }
  reset(data?: RuntimeSave) {
    if (data) validateRuntime(data);
    this.pending.clear();
    this.cancel();
    this.faces = new Map(data?.faces);
    this.items = new Map(data?.items);
    this.drops = new Map(data?.drops.map((d) => [d.uid, d]));
    this.time = data?.time ?? 0;
    this.next = Math.max(0, ...this.drops.keys()) + 1;
  }
  rotate(p: Vec3, turn?: number) {
    if (this.world.getBlock(p) !== B.Conveyor) return false;
    this.faces.set(key(p), turn ?? ((this.faces.get(key(p)) ?? 0) + 1) % 4);
    return true;
  }
  belt(p: Vec3) {
    const [x, z] = [
      [2, 0],
      [0, 2],
      [-2, 0],
      [0, -2],
    ][this.faces.get(key(p)) ?? 0];
    return { x, y: 0, z };
  }
  cancel() {
    this.progress = 0;
    this.mining = "";
  }
  mine(p: Vec3, dt: number) {
    const id = this.world.getBlock(p);
    if (
      !item(id) ||
      getBlockDefinition(id).hardness < 0 ||
      this.drops.size >= 256
    ) {
      this.cancel();
      return false;
    }
    const target = key(p) + "/" + id;
    if (this.mining !== target) {
      this.cancel();
      this.mining = target;
    }
    this.progress +=
      dt / Math.max(0.15, Math.min(4, getBlockDefinition(id).hardness * 0.45));
    if (this.progress < 1) return false;
    this.cancel();
    this.world.setBlock(p, B.Air);
    const uid = this.next++;
    this.drops.set(uid, { uid, id, p: { ...p }, age: 0, vy: 2 });
    return true;
  }
  take(id: B) {
    const count = this.items.get(id) ?? 0;
    if (!count) return false;
    if (count === 1) this.items.delete(id);
    else this.items.set(id, count - 1);
    return true;
  }
  step(dt: number, eye: Vec3, collect: boolean) {
    this.time += dt;
    this.ticks++;
    if (this.ticks % 60 === 0) {
      // A bounded deterministic sample of covered grass under opaque terrain.
      const origin = voxelAt(eye);
      for (let i = 0; i < 8; i++) {
        const n = Math.imul((this.ticks / 60) * 8 + i, 0x9e3779b1) >>> 0;
        const p = {
          x: origin.x + (n & 15) - 8,
          y: origin.y - ((n >>> 12) & 7),
          z: origin.z + ((n >>> 8) & 15) - 8,
        };
        if (
          this.world.isLoaded(p) &&
          this.world.getBlock(p) === B.Grass &&
          isSolid(this.world.getBlock({ ...p, y: p.y + 1 }))
        )
          this.world.setBlock(p, B.Dirt);
      }
    }
    if (this.ticks % 6 === 0) {
      let budget = 64;
      for (const [k, p] of this.pending) {
        if (!budget--) break;
        this.pending.delete(k);
        if (!this.world.isLoaded(p)) continue;
        const id = this.world.getBlock(p);
        if (
          id === B.Ladder &&
          !offsets
            .filter(([, y]) => y === 0)
            .some(([x, , z]) =>
              isSolid(this.world.getBlock({ ...p, x: p.x + x, z: p.z + z })),
            )
        )
          this.world.setBlock(p, B.Air);
      }
    }
    for (const [uid, d] of this.drops) {
      d.age += dt;
      if (d.age > 180 || d.p.y < -50) {
        this.drops.delete(uid);
        continue;
      }
      if (Math.abs(d.p.x - eye.x) > 48 || Math.abs(d.p.z - eye.z) > 48)
        continue;
      d.vy = Math.max(-18, d.vy - 18 * dt);
      const y = d.p.y + d.vy * dt,
        foot = voxelAt({ ...d.p, y: y - 0.12 });
      if (d.vy < 0 && isSolid(this.world.getBlock(foot))) {
        d.p.y = foot.y + 0.62;
        d.vy = 0;
      } else d.p.y = y;
      if (
        collect &&
        d.age > 0.25 &&
        Math.hypot(d.p.x - eye.x, d.p.y - eye.y + 0.9, d.p.z - eye.z) < 2.2
      ) {
        const count = this.items.get(d.id) ?? 0;
        if (count < 99) {
          this.items.set(d.id, count + 1);
          this.drops.delete(uid);
        }
      }
    }
  }
}
