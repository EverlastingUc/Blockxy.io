import { expect, it } from "vitest";
import { SeededTerrain } from "./generation";
import { TerrainStream } from "./terrain-stream";
import { VoxelWorld } from "./world";
it("bounds resident voxel buffers during 128 long-distance jumps", () => {
  const t = new SeededTerrain("soak"),
    w = new VoxelWorld(t),
    stream = new TerrainStream(w, t);
  for (let i = 0; i < 128; i++) {
    stream.update({ x: i * 340, y: 32, z: -i * 660 }, 2, 2);
    expect(w.loadedChunkCount).toBeLessThanOrEqual(2);
  }
  expect(t.editCount).toBe(0);
}, 20000);
