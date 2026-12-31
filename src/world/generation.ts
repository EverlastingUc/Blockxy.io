import { Chunk } from "./chunk";
import {
  chunkKey,
  chunkOrigin,
  indexToLocal,
  localVoxelIndex,
  voxelToChunk,
  voxelToLocal,
  type ChunkPosition,
  type VoxelPosition,
} from "./coordinates";
import { BlockId, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_WIDTH } from "./registry";

export const TERRAIN_VERSION = 2;
export const WORLD_LIMIT = 1_000_000;
export const normalizeSeed = (seed: string): string =>
  seed.trim().slice(0, 128) || "Blockxy";
export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (const c of normalizeSeed(seed))
    h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}
function hash(seed: number, x: number, y: number, z: number): number {
  let n =
    seed ^
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const smooth = (v: number) => v * v * (3 - 2 * v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export class TerrainGenerator {
  readonly seed: string;
  private readonly hash: number;
  constructor(
    seed: string,
    readonly version: 1 | 2 = 2,
  ) {
    this.seed = normalizeSeed(seed);
    this.hash = hashSeed(this.seed);
  }
  private noise(x: number, z: number, scale: number, salt: number): number {
    const a = x / scale,
      b = z / scale,
      i = Math.floor(a),
      j = Math.floor(b),
      u = smooth(a - i),
      v = smooth(b - j);
    return mix(
      mix(hash(this.hash, i, salt, j), hash(this.hash, i + 1, salt, j), u),
      mix(
        hash(this.hash, i, salt, j + 1),
        hash(this.hash, i + 1, salt, j + 1),
        u,
      ),
      v,
    );
  }
  height(x: number, z: number): number {
    if (this.version === 2) {
      const moisture = this.noise(x, z, 145, 34),
        ridge = this.noise(x, z, 64, 55);
      const river = Math.abs(this.noise(x, z, 96, 67) - 0.5);
      const relief =
        15 + moisture * 16 + ridge ** 3 * 22 + this.noise(x, z, 12, 8) * 4;
      const h = Math.min(relief, 19 + river * 200);
      return Math.floor(mix(29, h, smooth(Math.min(1, Math.hypot(x, z) / 18))));
    }
    return Math.floor(
      12 +
        this.noise(x, z, 90, 1) * 24 +
        this.noise(x, z, 25, 2) * 9 +
        this.noise(x, z, 8, 3) * 3,
    );
  }
  biome(x: number, z: number, top = this.height(x, z)) {
    if (top < 21) return "water";
    if (top >= 41) return "alpine";
    const climate = this.noise(x, z, 112, 31);
    return climate < 0.3 ? "dry" : climate > 0.6 ? "forest" : "grassland";
  }
  private tree(x: number, z: number): boolean {
    if (this.version === 2) {
      const roll = hash(this.hash, x, 8, z);
      if (roll > 0.04 || Math.hypot(x, z) < 7) return false;
      const biome = this.biome(x, z);
      return biome === "forest" || (biome === "grassland" && roll < 0.007);
    }
    return (
      Math.abs(x) + Math.abs(z) > 8 &&
      hash(this.hash, x, 8, z) < 0.012 &&
      this.height(x, z) < 40
    );
  }
  blockAt(p: VoxelPosition, columnTop?: number): BlockId {
    const { x, y, z } = p;
    if (
      Math.abs(x) > WORLD_LIMIT ||
      Math.abs(z) > WORLD_LIMIT ||
      y < -32 ||
      y >= 64
    )
      return BlockId.Air;
    const top = columnTop ?? this.height(x, z);
    if (y <= top) {
      if (y === -32) return BlockId.Bedrock;
      if (this.version === 2 && y < top - 4 && y > -30) {
        const a =
          Math.sin(x * 0.14 + y * 0.095 + (this.hash % 97)) +
          Math.cos(z * 0.16 - y * 0.1);
        const b =
          Math.sin((x + z) * 0.08 + y * 0.21) +
          Math.cos(x * 0.095 - z * 0.083 + (this.hash % 71));
        if (a * a + b * b < 0.13) return BlockId.Air;
      }
      const sandy =
        top < 20 ||
        (this.version === 2 &&
          y >= top - 3 &&
          (top <= 21 || this.biome(x, z, top) === "dry"));
      if (y === top)
        return sandy ? BlockId.Sand : top > 43 ? BlockId.Snow : BlockId.Grass;
      if (y >= top - 3) return sandy ? BlockId.Sandstone : BlockId.Dirt;
      const ore = hash(this.hash, x, y, z);
      if (y < -12 && ore < 0.004) return BlockId.DiamondOre;
      if (y < 2 && ore < 0.015) return BlockId.GoldOre;
      if (ore < 0.035) return BlockId.IronOre;
      if (ore < 0.065) return BlockId.CoalOre;
      return BlockId.Stone;
    }
    if (this.version === 2 && y <= 20) return BlockId.Water;
    if (y > top + 8 || y < 14) return BlockId.Air;
    if (this.tree(x, z) && y <= top + 4) return BlockId.OakLog;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) {
        const tx = x + dx,
          tz = z + dz;
        if (!this.tree(tx, tz)) continue;
        const dy = y - this.height(tx, tz) - 4;
        if (
          dy >= -1 &&
          dy <= 2 &&
          Math.abs(dx) + Math.abs(dz) + Math.abs(dy) <= 3
        )
          return BlockId.Leaves;
      }
    return BlockId.Air;
  }
  generate(position: ChunkPosition): Chunk {
    const c = new Chunk(),
      o = chunkOrigin(position);
    if (position.y !== 0 && position.y !== -1) return c;
    // Generate each column once; tree crowns are sampled across chunk edges.
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const wx = o.x + x,
          wz = o.z + z,
          top = this.height(wx, wz);
        if (Math.abs(wx) > WORLD_LIMIT || Math.abs(wz) > WORLD_LIMIT) continue;
        for (
          let y = Math.max(0, -32 - o.y);
          y < Math.min(CHUNK_HEIGHT, top + 9 - o.y);
          y++
        ) {
          c.blocks[x + CHUNK_WIDTH * (z + CHUNK_DEPTH * y)] = this.blockAt(
            { x: wx, y: o.y + y, z: wz },
            top,
          );
        }
      }
    return c;
  }
}
export interface SeedEdit {
  position: VoxelPosition;
  id: BlockId;
}
export interface SeedSave {
  version: 3;
  generatorVersion: 1 | 2;
  seed: string;
  edits: SeedEdit[];
}
/** Immutable terrain + sparse permanent edits. Air edits are intentional deletions. */
export class SeededTerrain {
  readonly generator: TerrainGenerator;
  private readonly roofs = new Map<string, Set<number>>();
  covered(x: number, z: number, top: number) {
    if (top <= 0) {
      for (let y = this.generator.height(x, z); y > top; y--)
        if (this.blockAt({ x, y, z }) !== BlockId.Air) return true;
    }
    for (const y of this.roofs.get(x + "," + z) ?? []) if (y > top) return true;
    return false;
  }
  private readonly edits = new Map<string, Map<number, BlockId>>();
  constructor(seed: string, version: 1 | 2 = 2) {
    this.generator = new TerrainGenerator(seed, version);
  }
  get seed(): string {
    return this.generator.seed;
  }
  get editCount(): number {
    return [...this.edits.values()].reduce((n, m) => n + m.size, 0);
  }
  blockAt(p: VoxelPosition): BlockId {
    return (
      this.edits
        .get(chunkKey(voxelToChunk(p)))
        ?.get(localVoxelIndex(voxelToLocal(p))) ?? this.generator.blockAt(p)
    );
  }
  generate(p: ChunkPosition): Chunk {
    return this.overlay(p, this.generator.generate(p));
  }
  overlay(p: ChunkPosition, c: Chunk) {
    for (const [index, id] of this.edits.get(chunkKey(p)) ?? [])
      c.blocks[index] = id;
    return c;
  }
  hasChunk(p: ChunkPosition): boolean {
    return p.y === 0 || p.y === -1 || this.edits.has(chunkKey(p));
  }
  record(p: VoxelPosition, id: BlockId, previous?: BlockId): void {
    // Derived flow is transient, including its later removal.
    if (
      id === BlockId.FlowingWater ||
      id === BlockId.FlowingLava ||
      ((previous === BlockId.FlowingWater ||
        previous === BlockId.FlowingLava) &&
        id === BlockId.Air)
    )
      return;
    const key = chunkKey(voxelToChunk(p)),
      index = localVoxelIndex(voxelToLocal(p));
    if (p.y >= 64) {
      const col = p.x + "," + p.z,
        ys = this.roofs.get(col) ?? new Set<number>();
      if (
        id !== BlockId.Air &&
        id !== BlockId.Glass &&
        id !== BlockId.Water &&
        id !== BlockId.Fire
      )
        ys.add(p.y);
      else ys.delete(p.y);
      if (ys.size) this.roofs.set(col, ys);
      else this.roofs.delete(col);
    }
    let entries = this.edits.get(key);
    if (id === this.generator.blockAt(p)) {
      entries?.delete(index);
      if (entries?.size === 0) this.edits.delete(key);
      return;
    }
    if (!entries) {
      entries = new Map();
      this.edits.set(key, entries);
    }
    entries.set(index, id);
  }
  save(): SeedSave {
    const edits: SeedEdit[] = [];
    for (const [key, entries] of this.edits) {
      const [x, y, z] = key.split(",").map(Number),
        o = chunkOrigin({ x, y, z });
      for (const [i, id] of entries) {
        const p = indexToLocal(i);
        edits.push({
          position: { x: o.x + p.x, y: o.y + p.y, z: o.z + p.z },
          id,
        });
      }
    }
    return {
      version: 3,
      generatorVersion: this.generator.version,
      seed: this.seed,
      edits,
    };
  }
  static parse(value: unknown): SeededTerrain {
    const s = value as Partial<SeedSave> | null;
    if (
      !s ||
      s.version !== 3 ||
      (s.generatorVersion !== 1 && s.generatorVersion !== 2) ||
      typeof s.seed !== "string" ||
      s.seed !== normalizeSeed(s.seed) ||
      !Array.isArray(s.edits)
    )
      throw new TypeError("Invalid seeded save");
    const terrain = new SeededTerrain(s.seed, s.generatorVersion),
      seen = new Set<string>();
    for (const edit of s.edits) {
      const p = edit?.position,
        id = edit?.id;
      if (
        !p ||
        ![p.x, p.y, p.z].every(
          (n) => Number.isSafeInteger(n) && Math.abs(n) <= WORLD_LIMIT,
        ) ||
        !Number.isInteger(id) ||
        id < BlockId.Air ||
        id > BlockId.Fire ||
        id === BlockId.FlowingWater ||
        id === BlockId.FlowingLava
      )
        throw new TypeError("Invalid seed edit");
      const key = `${p.x},${p.y},${p.z}`;
      if (seen.has(key)) throw new TypeError("Duplicate seed edit");
      seen.add(key);
      terrain.record(p, id);
    }
    return terrain;
  }
}
