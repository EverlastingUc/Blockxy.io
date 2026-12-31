import { Chunk } from "./chunk";
import { chunkKey, voxelToChunk, type ChunkPosition } from "./coordinates";
import { desiredChunkPositions } from "./streaming";
import type { SeededTerrain } from "./generation";
import type { VoxelWorld } from "./world";
import type { Vec3 } from "../physics/kinematics";

const WORKER_TIMEOUT_MS = 15_000;

/** Budget materialization and release distant voxel buffers. Edits live in SeededTerrain. */
export class TerrainStream {
  private signature = "";
  private pending: ChunkPosition[] = [];
  private worker?: Worker;
  private running = new Map<string, number>();
  private desired = new Set<string>();
  private recentLoads = new Map<string, ChunkPosition>();
  private detach: () => void;
  private disposed = false;

  constructor(private world: VoxelWorld, private terrain: SeededTerrain) {
    // Edits can materialize chunks even when the player remains stationary.
    // Track only new loads between full streaming reconciliations.
    this.detach = world.onChunkLoaded(position => this.recentLoads.set(chunkKey(position), position));
    if (typeof Worker === "undefined") return;
    try {
      const worker = new Worker(new URL("./terrain.worker.ts", import.meta.url), { type: "module" });
      this.worker = worker;
      worker.onmessage = ({ data: { p, blocks } }) => {
        if (this.worker !== worker || this.disposed) return;
        const k = chunkKey(p);
        if (!this.running.has(k)) return;
        this.running.delete(k);
        if (!this.desired.has(k) || world.getChunk(p)) return;
        const c = new Chunk();
        if (!(blocks instanceof Uint8Array) || blocks.length !== c.blocks.length) {
          this.failWorker();
          return;
        }
        c.blocks.set(blocks);
        world.ensureChunk(p, terrain.overlay(p, c));
      };
      worker.onerror = () => this.failWorker();
      worker.onmessageerror = () => this.failWorker();
    } catch {
      this.failWorker();
    }
  }

  private failWorker() {
    this.worker?.terminate();
    this.worker = undefined;
    this.running.clear();
    // Rebuild the desired queue on the next update, using the same generator.
    this.signature = "";
  }

  dispose() {
    this.disposed = true;
    this.failWorker();
    this.detach();
    this.pending = [];
    this.desired.clear();
    this.recentLoads.clear();
  }

  get backlog() {
    return this.pending.length + this.running.size;
  }

  update(eye: Vec3, distance: number, budget = 4): boolean {
    if (this.disposed) return false;
    const now = Date.now();
    if ([...this.running.values()].some(started => now - started >= WORKER_TIMEOUT_MS)) this.failWorker();
    const center = voxelToChunk({
      x: Math.floor(eye.x + 0.5),
      y: Math.floor(eye.y + 0.5),
      z: Math.floor(eye.z + 0.5),
    });
    const signature = chunkKey(center) + ":" + distance;
    let changed = false;
    const evict = (p: ChunkPosition) => {
      if (Math.hypot(p.x - center.x, p.z - center.z) > distance + 1 ||
          Math.abs(p.y - center.y) > 2) {
        if (this.world.deleteChunk(p)) changed = true;
      }
    };
    if (signature !== this.signature) {
      this.signature = signature;
      const desired = desiredChunkPositions(center, distance, 1).filter(p => this.terrain.hasChunk(p));
      desired.sort((a, b) =>
        Math.hypot(a.x - center.x, a.z - center.z, (a.y - center.y) * 2) -
        Math.hypot(b.x - center.x, b.z - center.z, (b.y - center.y) * 2));
      this.desired = new Set(desired.map(chunkKey));
      this.pending = desired.filter(p => !this.world.getChunk(p) && !this.running.has(chunkKey(p)));
      for (const [k] of this.world.entries()) {
        const [x, y, z] = k.split(",").map(Number);
        evict({ x, y, z });
      }
    } else {
      for (const p of this.recentLoads.values()) evict(p);
    }
    this.recentLoads.clear();

    for (let i = 0; i < budget && this.pending.length; i++) {
      if (this.worker && this.running.size >= 3) break;
      const p = this.pending.shift()!;
      if (this.world.getChunk(p)) continue;
      if (this.worker) {
        this.running.set(chunkKey(p), now);
        try {
          this.worker.postMessage({ p, seed: this.terrain.seed, version: this.terrain.generator.version });
        } catch {
          this.failWorker();
          this.world.ensureChunk(p);
          changed = true;
          break;
        }
      } else {
        this.world.ensureChunk(p);
        changed = true;
      }
    }
    return changed;
  }
}
