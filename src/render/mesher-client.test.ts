import { afterEach, expect, it, vi } from "vitest";
import { MeshingExecutor, PADDED_CHUNK_DEPTH, PADDED_CHUNK_HEIGHT, PADDED_CHUNK_WIDTH } from "./mesher-client";
import { BlockId } from "../world/registry";
import type { TextureAtlasLayout } from "./atlas";

const blocks = new Uint16Array(PADDED_CHUNK_WIDTH * PADDED_CHUNK_DEPTH * PADDED_CHUNK_HEIGHT);
const atlas: TextureAtlasLayout = new Map();
const sample = () => BlockId.Air;
afterEach(() => vi.useRealTimers());

it("falls back for unanswered meshing requests and releases their timers", async () => {
  vi.useFakeTimers();
  const terminate = vi.fn();
  const executor = new MeshingExecutor({ postMessage() {}, addEventListener() {}, terminate });
  const first = executor.build(blocks, atlas, sample);
  const second = executor.build(blocks, atlas, sample);
  await vi.advanceTimersByTimeAsync(15_001);
  expect((await first).opaque.faceCount).toBe(0);
  expect((await second).opaque.faceCount).toBe(0);
  expect(terminate).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  expect((await executor.build(blocks, atlas, sample)).opaque.faceCount).toBe(0);
  executor.dispose();
});

it("cancels outstanding jobs on disposal instead of computing discarded meshes", async () => {
  vi.useFakeTimers();
  const executor = new MeshingExecutor({ postMessage() {}, addEventListener() {}, terminate() {} });
  const result = expect(executor.build(blocks, atlas, sample)).rejects.toThrow("disposed");
  executor.dispose();
  await result;
  expect(vi.getTimerCount()).toBe(0);
});
