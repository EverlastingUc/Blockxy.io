import { Chunk } from "./chunk";
import { chunkKey, voxelToChunk, type ChunkPosition } from "./coordinates";
import { desiredChunkPositions } from "./streaming";
import type { SeededTerrain } from "./generation";
import type { VoxelWorld } from "./world";
import type { Vec3 } from "../physics/kinematics";
/** Budget materialization and release distant voxel buffers. Edits live in SeededTerrain. */
export class TerrainStream {
  private signature = "";
  private pending: ChunkPosition[] = [];
  private worker?: Worker;
  private running = new Map<string, ChunkPosition>();
  private desired = new Set<string>();
  constructor(
    private world: VoxelWorld,
    private terrain: SeededTerrain,
  ) {
    if (typeof Worker === "undefined") return;
    try {
      this.worker = new Worker(
        new URL("./terrain.worker.ts", import.meta.url),
        { type: "module" },
      );
      this.worker.onmessage = ({ data: { p, blocks } }) => {
        const k = chunkKey(p);
        this.running.delete(k);
        if (!this.desired.has(k) || world.getChunk(p)) return;
        const c = new Chunk();
        c.blocks.set(blocks);
        world.ensureChunk(p, terrain.overlay(p, c));
      };
      this.worker.onerror = () => {
        this.dispose();
        this.signature = "";
      };
    } catch {
      this.worker = undefined;
    }
  }
  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
    this.running.clear();
    this.desired.clear();
  }
  get backlog() {
    return this.pending.length + this.running.size;
  }
  update(eye: Vec3, distance: number, budget = 4): boolean {
    const center = voxelToChunk({
      x: Math.floor(eye.x + 0.5),
      y: Math.floor(eye.y + 0.5),
      z: Math.floor(eye.z + 0.5),
    });
    const signature = chunkKey(center) + ":" + distance;
    let changed = false;
    if (signature !== this.signature) {
      this.signature = signature;
      const desired = desiredChunkPositions(center, distance, 1).filter((p) =>
        this.terrain.hasChunk(p),
      );
      desired.sort(
        (a, b) =>
          Math.hypot(a.x - center.x, a.z - center.z, (a.y - center.y) * 2) -
          Math.hypot(b.x - center.x, b.z - center.z, (b.y - center.y) * 2),
      );
      this.desired = new Set(desired.map(chunkKey));
      this.pending = desired.filter(
        (p) => !this.world.getChunk(p) && !this.running.has(chunkKey(p)),
      );
      for (const [key] of this.world.entries()) {
        const [x, y, z] = key.split(",").map(Number);
        if (
          Math.hypot(x - center.x, z - center.z) > distance + 1 ||
          Math.abs(y - center.y) > 2
        ) {
          this.world.deleteChunk({ x, y, z });
          changed = true;
        }
      }
    }
    for (let i = 0; i < budget && this.pending.length; i++) {
      if (this.worker && this.running.size >= 3) break;
      const p = this.pending.shift()!;
      if (this.world.getChunk(p)) continue;
      if (this.worker) {
        this.running.set(chunkKey(p), p);
        this.worker.postMessage({
          p,
          seed: this.terrain.seed,
          version: this.terrain.generator.version,
        });
      } else {
        this.world.ensureChunk(p);
        changed = true;
      }
    }
    return changed;
  }
}
