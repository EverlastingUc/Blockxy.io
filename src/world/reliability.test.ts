import { afterEach, describe, expect, it, vi } from "vitest";
import { canRestoreCheckpoint, decode } from "./archive";
import { SeededTerrain } from "./generation";
import { BlockId } from "./registry";
import { Runtime, validateRuntime, type RuntimeSave } from "./runtime";
import { TerrainStream } from "./terrain-stream";
import { VoxelWorld } from "./world";

const valid: RuntimeSave = { time: 0, faces: [], items: [], drops: [] };
const origin = { x: 0, y: 30, z: 0 };

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("world reliability", () => {
  it("rejects invalid or ambiguous runtime saves while keeping valid saves", () => {
    const invalid = [
      { ...valid, time: -1 },
      { ...valid, items: [[BlockId.Dirt, 1], [BlockId.Dirt, 2]] },
      { ...valid, faces: [["1000001,0,0", 1]] },
      { ...valid, faces: [["1,0,0", 1], ["1,0,0", 2]] },
      { ...valid, faces: [["01,0,0", 1]] },
      { ...valid, faces: [null] },
      { ...valid, drops: [null] },
    ];
    for (const r of invalid) expect(() => validateRuntime(r)).toThrow();
    const state = { ...valid, faces: [["-1000000,0,1000000", 3]], items: [[BlockId.Stone, 2]] };
    expect(validateRuntime(state)).toEqual(state);
    const terrain = new SeededTerrain("test");
    expect(() => decode({ ...terrain.save(), stamp: -1 })).toThrow();
    expect(() => decode({ ...terrain.save(), runtime: null as unknown as RuntimeSave })).toThrow();
  });

  it("does not mutate imported drop snapshots", () => {
    const runtime = new Runtime(new VoxelWorld());
    const data = { ...valid, drops: [{ uid: 1, id: BlockId.Dirt, p: {...origin}, age: 0, vy: 0 }] };
    runtime.reset(data);
    runtime.step(1/60, origin, false);
    expect(data.drops[0].age).toBe(0);
    expect(data.drops[0].p).toEqual(origin);
  });

  it("rejects late checkpoint recovery after an edit, save, or world switch", () => {
    const terrain = new SeededTerrain("test");
    const world = new VoxelWorld(terrain), runtime = new Runtime(world);
    const state = () => ({ terrain, worldRevision: world.editRevision, runtimeRevision: runtime.editRevision, stamp: 1 });
    const before = state(), checkpoint = { ...terrain.save(), stamp: 2 };
    expect(canRestoreCheckpoint(before, state(), checkpoint)).toBe(true);
    expect(canRestoreCheckpoint(before, { ...state(), stamp: 2 }, checkpoint)).toBe(false);
    expect(canRestoreCheckpoint(before, { ...state(), terrain: new SeededTerrain("test") }, checkpoint)).toBe(false);
    world.setBlock({ ...origin, y: 90 }, BlockId.Conveyor);
    expect(canRestoreCheckpoint(before, state(), checkpoint)).toBe(false);
    const afterEdit = state();
    runtime.rotate({ ...origin, y: 90 });
    expect(canRestoreCheckpoint(afterEdit, state(), checkpoint)).toBe(false);
  });

  it("evicts newly materialized distant chunks at a stationary center without losing edits", () => {
    const terrain = new SeededTerrain("test"), world = new VoxelWorld(terrain), stream = new TerrainStream(world, terrain);
    stream.update(origin, 2, 2);
    const distant = { x: 1000, y: 120, z: 1000 };
    world.setBlock(distant, BlockId.Dirt);
    expect(world.getChunk({ x: 62, y: 1, z: 62 })).toBeDefined();
    expect(stream.update(origin, 2, 0)).toBe(true);
    expect(world.getChunk({ x: 62, y: 1, z: 62 })).toBeUndefined();
    expect(world.getBlock(distant)).toBe(BlockId.Dirt);
    stream.dispose();
    expect(stream.backlog).toBe(0);
  });

  it("recovers a stalled terrain worker through the existing deterministic fallback", () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    vi.stubGlobal("Worker", class {
      postMessage() {}
      terminate() { terminate(); }
    });
    const terrain = new SeededTerrain("test"), world = new VoxelWorld(terrain), stream = new TerrainStream(world, terrain);
    stream.update(origin, 1, 3);
    expect(world.loadedChunkCount).toBe(0);
    vi.advanceTimersByTime(15_001);
    expect(stream.update(origin, 1, 2)).toBe(true);
    expect(terminate).toHaveBeenCalledOnce();
    expect(world.loadedChunkCount).toBe(2);
    stream.dispose();
  });
});
