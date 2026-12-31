import { buildChunkMesh, type ChunkMesh } from "./mesher";
import type { AtlasTile, TextureAtlasLayout } from "./atlas";
import type { BlockId } from "../world/registry";

export const PADDED_CHUNK_WIDTH = 18;
export const PADDED_CHUNK_DEPTH = 18;
export const PADDED_CHUNK_HEIGHT = 66;

export type PaddedChunk = Uint16Array;

interface WorkerRequest {
  readonly id: number;
  readonly blocks: PaddedChunk;
  readonly atlas: readonly (readonly [string, AtlasTile])[];
}

interface WorkerResponse {
  readonly id: number;
  readonly mesh: ChunkMesh;
}

const WORKER_TIMEOUT_MS = 15_000;
interface PendingMesh {
  readonly resolve: (mesh: ChunkMesh) => void;
  readonly reject: (reason: unknown) => void;
  readonly fallback: () => ChunkMesh;
  readonly timer: ReturnType<typeof setTimeout>;
}

interface WorkerLike {
  postMessage(message: WorkerRequest, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<WorkerResponse>) => void): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
  terminate(): void;
}

export class MeshingExecutor {
  private nextId = 1;
  private readonly pending = new Map<number, PendingMesh>();
  private activeWorker?: WorkerLike;

  constructor(worker?: WorkerLike) {
    this.activeWorker = worker;
    worker?.addEventListener("message", (event) => {
      if (this.activeWorker !== worker) return;
      const pending = this.pending.get(event.data.id);
      if (!pending) return;
      this.pending.delete(event.data.id);
      clearTimeout(pending.timer);
      pending.resolve(event.data.mesh);
    });
    worker?.addEventListener("error", () => {
      if (this.activeWorker === worker) this.fallbackAll();
    });
  }

  private fallbackAll(): void {
    this.activeWorker?.terminate();
    this.activeWorker = undefined;
    for (const [id, pending] of this.pending) {
      this.pending.delete(id);
      clearTimeout(pending.timer);
      try { pending.resolve(pending.fallback()); }
      catch (error) { pending.reject(error); }
    }
  }

  build(
    blocks: PaddedChunk,
    atlas: TextureAtlasLayout,
    _fallbackSample: (x: number, y: number, z: number) => BlockId,
  ): Promise<ChunkMesh> {
    const fallback = (): ChunkMesh => buildChunkMesh((x,y,z)=>
      blocks[x+1+PADDED_CHUNK_WIDTH*(z+1+PADDED_CHUNK_DEPTH*(y+1))] as BlockId,atlas,true);
    void _fallbackSample;
    if (!this.activeWorker) return Promise.resolve().then(fallback);

    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fallbackAll(), WORKER_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, fallback, timer });
      const transferable = blocks.slice();
      try {
        this.activeWorker?.postMessage({ id, blocks: transferable, atlas: [...atlas] }, [transferable.buffer]);
      } catch {
        this.fallbackAll();
      }
    });
  }

  dispose(): void {
    this.activeWorker?.terminate();
    this.activeWorker = undefined;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Meshing executor disposed"));
    }
    this.pending.clear();
  }
}

export function createMeshingExecutor(): MeshingExecutor {
  if (typeof Worker === "undefined") return new MeshingExecutor();
  try {
    const worker = new Worker(new URL("./mesher.worker.ts", import.meta.url), { type: "module" });
    return new MeshingExecutor(worker);
  } catch {
    return new MeshingExecutor();
  }
}
