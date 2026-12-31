import { it, expect } from "vitest";
import { Runtime, validateRuntime } from "./runtime";
import { Room, type Command } from "./room";
import { VoxelWorld } from "./world";
import { SeededTerrain } from "./generation";
import { BlockId as B } from "./registry";
import { Quality } from "./quality";
const p = { x: 0, y: 0, z: 0 };
it("mines, spawns, collects and consumes exactly one item", () => {
  const world = new VoxelWorld(),
    r = new Runtime(world);
  world.setBlock(p, B.Stone);
  world.setBlock({ ...p, y: -1 }, B.Dirt);
  expect(r.mine(p, 0.01)).toBe(false);
  expect(r.mine(p, 1)).toBe(true);
  const save = r.save();
  r.reset(save);
  expect(r.drops.size).toBe(1);
  for (let i = 0; i < 60; i++) r.step(1 / 60, { ...p, y: 1 }, true);
  expect(r.take(B.Stone)).toBe(true);
  expect(r.take(B.Stone)).toBe(false);
  expect(() => validateRuntime({ ...save, items: [[B.Dirt, -1]] })).toThrow();
});
it("restores conveyor state and checks ladder support", () => {
  const w = new VoxelWorld(),
    r = new Runtime(w);
  w.setBlock(p, B.Conveyor);
  r.rotate(p, 1);
  r.reset(r.save());
  expect(r.belt(p).z).toBe(2);
  w.setBlock(p, B.Ladder);
  for (let i = 0; i < 6; i++) r.step(1 / 60, p, false);
  expect(w.getBlock(p)).toBe(B.Air);
});
it("keeps v1 saves on v1 and generates water, caves and regions on v2", () => {
  const old = new SeededTerrain("test", 1);
  expect(SeededTerrain.parse(old.save()).generator.version).toBe(1);
  const g = new SeededTerrain("test").generator,
    biomes = new Set<string>();
  let wet = false,
    cave = false;
  for (let x = -500; x < 500; x++) {
    biomes.add(g.biome(x, 34));
    wet ||= g.blockAt({ x, y: 20, z: 34 }) === B.Water;
    cave ||= g.blockAt({ x, y: -8, z: 34 }) === B.Air;
  }
  expect(wet && cave).toBe(true);
  expect(biomes.size).toBeGreaterThan(2);
});
it("rejects repeated inputs and reconciles after skipped sequence numbers", () => {
  const room = new Room(),
    id = room.join(),
    other = room.join();
  const send = (seq: number, forward: number) =>
    room.command(id, {
      kind: "move",
      seq,
      forward,
      right: 0,
      vertical: 0,
      yaw: 0,
      block: 0,
      direction: p,
    });
  send(1, 1);
  send(1, 1);
  send(2, 3);
  send(4, 1);
  send(3, 1);
  expect(room.players.get(id)!.queue.length).toBe(2);
  room.tick();
  room.tick();
  expect(room.snapshot(id).ack).toBe(4);
  expect(room.snapshot(id).near.length).toBe(1);
  room.players.get(other)!.state.position.x = 200;
  expect(room.snapshot(id).near.length).toBe(0);
});
it("computes the edit target server-side and resyncs the world", () => {
  const room = new Room(),
    id = room.join();
  const cmd: Command = { seq: 1, forward: 0, right: 0, vertical: 0, yaw: 0 };
  const event = room.command(id, {
    ...cmd,
    kind: "edit",
    direction: { ...p, y: -1 },
    block: 0,
  })!;
  expect(event.q.y).toBe(29);
  expect(SeededTerrain.parse(room.terrain.save()).blockAt(event.q)).toBe(0);
});
it("lowers quality when frame time is high", () => {
  const q = new Quality();
  for (let i = 0; i < 120; i++) q.record(0.07, 0);
  expect(q.scale).toBeLessThan(1);
  expect(q.limit).toBeLessThan(12);
});
import { Illumination } from "./illumination";
import { createPaddedChunk } from "../render/chunk-renderer";
it("turns off light across a resident chunk boundary", () => {
  const w = new VoxelWorld(),
    light = new Illumination(w);
  w.ensureChunk(p);
  w.ensureChunk({ ...p, x: 1 });
  const source = { x: 14, y: 30, z: 7 },
    target = { ...source, x: 17 };
  w.setBlock(source, B.Fire);
  light.update();
  expect(light.level(target)).toBe(12);
  w.setBlock(source, B.Air);
  light.update();
  expect(light.level(target)).toBe(0);
});
it("masks direct sky from a roof in the next section", () => {
  const t = new SeededTerrain("roof"),
    w = new VoxelWorld(t);
  w.roof = (x, z, y) => t.covered(x, z, y);
  w.setBlock({ x: 0, y: 67, z: 0 }, B.Stone);
  expect(createPaddedChunk(w, p)[1 + 18 * (1 + 18 * 65)] & 2048).toBe(2048);
});
