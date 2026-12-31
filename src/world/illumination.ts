import { BlockId as B, getBlockDefinition } from "./registry";
import {
  chunkKey,
  chunkOrigin,
  voxelToChunk,
  voxelToLocal,
  localVoxelIndex,
  type VoxelPosition,
} from "./coordinates";
import type { VoxelWorld } from "./world";
const luminous = (id: B) =>
  id === B.Fire || id === B.Lava || id === B.FlowingLava;
const opaque = (id: B) =>
  !!id && !luminous(id) && !getBlockDefinition(id).transparent;
const axes = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
// Store light only in resident chunks reached by an emitter. Rebuild on occluder changes.
export class Illumination {
  private sources = new Map<string, VoxelPosition>();
  private fields = new Map<string, Uint8Array>();
  private dirty = false;
  constructor(private world: VoxelWorld) {
    world.onChunkLoaded((c, chunk) => {
      const o = chunkOrigin(c);
      chunk.forEachOccupied((p, id) => {
        if (luminous(id)) {
          const q = { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
          this.sources.set(chunkKey(q), q);
        }
      });
      if (this.sources.size) this.dirty = true;
    });
    world.onChange(({ position, current, previous }) => {
      if (luminous(current)) this.sources.set(chunkKey(position), position);
      else this.sources.delete(chunkKey(position));
      if (
        luminous(current) ||
        luminous(previous) ||
        (this.sources.size && opaque(current) !== opaque(previous))
      )
        this.dirty = true;
    });
  }
  clear() {
    this.sources.clear();
    this.fields.clear();
    this.dirty = false;
  }
  level(p: VoxelPosition) {
    return (
      this.fields.get(chunkKey(voxelToChunk(p)))?.[
        localVoxelIndex(voxelToLocal(p))
      ] ?? 0
    );
  }
  prune() {
    for (const [k, p] of this.sources)
      if (!this.world.isLoaded(p)) {
        this.sources.delete(k);
        this.dirty = true;
      }
    for (const k of this.fields.keys()) {
      const [x, y, z] = k.split(",").map(Number);
      if (!this.world.getChunk({ x, y, z })) {
        this.fields.delete(k);
        this.dirty = true;
      }
    }
  }
  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const old = this.fields;
    this.fields = new Map();
    const queue: VoxelPosition[] = [];
    const push = (p: VoxelPosition, n: number) => {
      const c = voxelToChunk(p),
        k = chunkKey(c);
      if (!this.world.getChunk(c)) return;
      let buffer = this.fields.get(k);
      if (!buffer) {
        buffer = new Uint8Array(16384);
        this.fields.set(k, buffer);
      }
      const i = localVoxelIndex(voxelToLocal(p));
      if (buffer[i] >= n || opaque(this.world.getBlock(p))) return;
      buffer[i] = n;
      queue.push(p);
    };
    for (const p of this.sources.values()) push(p, 15);
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i],
        level = this.level(p) - 1;
      if (level > 0)
        for (const [x, y, z] of axes)
          push({ x: p.x + x, y: p.y + y, z: p.z + z }, level);
    }
    for (const k of new Set([...old.keys(), ...this.fields.keys()])) {
      const a = old.get(k),
        b = this.fields.get(k);
      if (a && b && a.every((v, i) => v === b[i])) continue;
      const [x, y, z] = k.split(",").map(Number);
      this.world.invalidate(chunkOrigin({ x, y, z }));
    }
  }
}
