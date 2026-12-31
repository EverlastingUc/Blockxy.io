import { BlockId, getBlockDefinition, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_WIDTH } from "./registry";
import { Chunk } from "./chunk";
import { chunkKey, voxelToChunk, voxelToLocal, type ChunkPosition, type VoxelPosition } from "./coordinates";

export interface BlockChange {
  readonly position: VoxelPosition;
  readonly previous: BlockId;
  readonly current: BlockId;
}

export interface ChunkSource {
  generate(position:ChunkPosition):Chunk;
  blockAt(position:VoxelPosition):BlockId;
  record(position:VoxelPosition,id:BlockId,previous:BlockId):void;
}
export class VoxelWorld {
  constructor(private source?:ChunkSource){}
  setSource(source?:ChunkSource):void{this.clear();this.source=source;}
  lightLevel?:(p:VoxelPosition)=>number;
  roof?:(x:number,z:number,y:number)=>boolean;
  fluidLevel?:(p:VoxelPosition)=>number;
  invalidate(p:VoxelPosition){
    const c=voxelToChunk(p);
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      const k=chunkKey({...c,x:c.x+x,z:c.z+z}),chunk=this.chunks.get(k);
      if(chunk){chunk.revision++;this.dirtyChunks.add(k);}
    }
  }
  get procedural():boolean{return !!this.source;}
  isLoaded(position:VoxelPosition):boolean{return !this.source||this.getChunk(voxelToChunk(position))!==undefined;}
  private readonly chunks = new Map<string, Chunk>();
  private edits = 0;
  get editRevision(): number { return this.edits; }
  private readonly dirtyChunks = new Set<string>();
  private readonly chunkListeners = new Set<(position:ChunkPosition,chunk:Chunk)=>void>();
  onChunkLoaded(listener:(position:ChunkPosition,chunk:Chunk)=>void):()=>void{
    this.chunkListeners.add(listener);return ()=>this.chunkListeners.delete(listener);
  }
  private readonly listeners = new Set<(change: BlockChange) => void>();
  onChange(listener: (change: BlockChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getChunk(position: ChunkPosition): Chunk | undefined {
    return this.chunks.get(chunkKey(position));
  }

  ensureChunk(position: ChunkPosition, prepared?:Chunk): Chunk {
    const key = chunkKey(position);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = prepared ?? this.source?.generate(position) ?? new Chunk();
      this.chunks.set(key, chunk);
      this.dirtyChunks.add(key);
      for(const listener of this.chunkListeners)listener(position,chunk);
    }
    return chunk;
  }

  getBlock(position: VoxelPosition): BlockId {
    const chunkPosition = voxelToChunk(position);
    return this.getChunk(chunkPosition)?.get(voxelToLocal(position)) ?? this.source?.blockAt(position) ?? BlockId.Air;
  }

  setBlock(position: VoxelPosition, id: BlockId): BlockChange {
    if (id !== BlockId.Air) getBlockDefinition(id);
    const chunkPosition = voxelToChunk(position);
    const local = voxelToLocal(position);
    const previous = this.getBlock(position);
    if (previous === id) return { position, previous, current: id };

    this.ensureChunk(chunkPosition).set(local, id);
    this.edits++;
    this.source?.record(position,id,previous);
    this.dirtyChunks.add(chunkKey(chunkPosition));

    // Face visibility, corner occlusion and light can depend on diagonal chunks.
    const neighbours: ChunkPosition[] = [];
    const xs=[0,...(local.x===0?[-1]:[]),...(local.x===CHUNK_WIDTH-1?[1]:[])];
    const ys=[0,...(local.y===0?[-1]:[]),...(local.y===CHUNK_HEIGHT-1?[1]:[])];
    const zs=[0,...(local.z===0?[-1]:[]),...(local.z===CHUNK_DEPTH-1?[1]:[])];
    for(const x of xs)for(const y of ys)for(const z of zs)if(x||y||z)
      neighbours.push({x:chunkPosition.x+x,y:chunkPosition.y+y,z:chunkPosition.z+z});

    for (const neighbour of neighbours) {
      const key = chunkKey(neighbour);
      const adjacent = this.chunks.get(key);
      if (adjacent) { adjacent.revision++; this.dirtyChunks.add(key); }
    }

    const change = { position, previous, current: id };
    for (const listener of this.listeners) listener(change);
    return change;
  }

  deleteChunk(position: ChunkPosition): boolean {
    const key = chunkKey(position);
    this.dirtyChunks.delete(key);
    return this.chunks.delete(key);
  }

  entries(): IterableIterator<[string, Chunk]> {
    return this.chunks.entries();
  }

  consumeDirtyChunks(): ChunkPosition[] {
    const positions = [...this.dirtyChunks].map((key) => {
      const [x, y, z] = key.split(",").map(Number);
      return { x, y, z };
    });
    this.dirtyChunks.clear();
    return positions;
  }

  get loadedChunkCount(): number {
    return this.chunks.size;
  }

  clear(): void {
    this.chunks.clear();
    this.dirtyChunks.clear();
  }
}
