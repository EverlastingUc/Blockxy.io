import * as THREE from "three";
import { chunkOrigin, chunkKey, voxelToChunk, type ChunkPosition } from "../world/coordinates";
import { CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_WIDTH } from "../world/registry";
import type { VoxelWorld } from "../world/world";
import type { TextureAtlasLayout } from "./atlas";
import { createMeshingExecutor, type MeshingExecutor, type PaddedChunk, PADDED_CHUNK_DEPTH, PADDED_CHUNK_HEIGHT, PADDED_CHUNK_WIDTH } from "./mesher-client";
import type { ChunkMesh, MeshBuffers } from "./mesher";
import { ChunkStreamer } from "../world/streaming";

const paddedIndex = (x: number, y: number, z: number): number =>
  x + PADDED_CHUNK_WIDTH * (z + PADDED_CHUNK_DEPTH * y);

/** Copies a chunk plus its one-voxel border from the world model for seam-free meshing. */
export function createPaddedChunk(world: VoxelWorld, position: ChunkPosition): PaddedChunk {
  const origin = chunkOrigin(position);
  const blocks = new Uint16Array(PADDED_CHUNK_WIDTH * PADDED_CHUNK_DEPTH * PADDED_CHUNK_HEIGHT);
  for (let y = -1; y <= CHUNK_HEIGHT; y += 1) {
    for (let z = -1; z <= CHUNK_DEPTH; z += 1) {
      for (let x = -1; x <= CHUNK_WIDTH; x += 1) {
        const p={x:origin.x+x,y:origin.y+y,z:origin.z+z},id=world.getBlock(p);
        blocks[paddedIndex(x+1,y+1,z+1)]=id|((world.lightLevel?.(p)??0)<<12)|(y===64&&world.roof?.(p.x,p.z,p.y)?2048:0)|((id===22||id===23?world.fluidLevel?.(p)??0:0)<<8);
      }
    }
  }
  return blocks;
}

function geometryFromBuffers(buffers: MeshBuffers): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(buffers.positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(buffers.normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(buffers.uvs, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(buffers.colors, 4));
  geometry.setAttribute("repeatUv",new THREE.BufferAttribute(buffers.repeatUvs,2));
  geometry.setAttribute("atlasRect",new THREE.BufferAttribute(buffers.atlasRects,4));
  geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

const LAYERS = ["opaque", "cutout", "translucent"] as const;
type RenderedChunk = { readonly group: THREE.Group; readonly revision: number };

/**
 * Owns only Three.js chunk visuals. VoxelWorld remains the source of truth and
 * can be tested or saved without constructing a renderer.
 */
export class ChunkRenderManager {
  private readonly streamer = new ChunkStreamer();
  private readonly rendered = new Map<string, RenderedChunk>();
  private readonly pendingRevisions = new Map<string, number>();
  private readonly activeKeys = new Set<string>();
  private readonly materials: Record<(typeof LAYERS)[number], THREE.MeshStandardMaterial>;
  private readonly executor: MeshingExecutor;
  private readonly queue=new Map<string,ChunkPosition>();
  private inFlight=0;
  private center:ChunkPosition={x:0,y:0,z:0};
  private enqueue(position:ChunkPosition):void{
    if(this.activeKeys.has(chunkKey(position)))this.queue.set(chunkKey(position),position);
  }
  private pump():void{
    if(this.disposed||this.inFlight>=2)return;
    const distance=(p:ChunkPosition)=>Math.hypot(p.x-this.center.x,p.z-this.center.z,(p.y-this.center.y)*2);
    const jobs=[...this.queue.values()].sort((a,b)=>distance(a)-distance(b));
    for(const p of jobs){
      if(this.inFlight>=2)break;
      this.queue.delete(chunkKey(p));
      if(!this.activeKeys.has(chunkKey(p))||!this.world.getChunk(p))continue;
      this.inFlight++;
      void this.rebuild(p).finally(()=>{this.inFlight--;});
    }
  }
  private disposed = false;
  private generation=0;
  private ambientOcclusion = true;
  private detailDistance=3;
  private waterOpacity={value:.72};

  setAmbientOcclusion(enabled: boolean, detailDistance=3): void {
    if (this.ambientOcclusion === enabled && this.detailDistance===detailDistance) return;
    this.ambientOcclusion = enabled;this.detailDistance=detailDistance;
    this.clear();
  }

  private lastCenterKey = "";
  private lastRenderDistance = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly world: VoxelWorld,
    private readonly atlasTexture: THREE.Texture,
    private readonly atlasLayout: TextureAtlasLayout,
    executor: MeshingExecutor = createMeshingExecutor(),
  ) {
    this.executor = executor;
    this.materials = {
      opaque: new THREE.MeshStandardMaterial({ map: atlasTexture, roughness: 1, vertexColors: true }),
      cutout: new THREE.MeshStandardMaterial({ map: atlasTexture, roughness: 1, alphaTest: 0.35, vertexColors: true }),
      translucent: new THREE.MeshStandardMaterial({
        map: atlasTexture, roughness: 0.25, metalness: 0.12, transparent: true, opacity: 1, vertexColors: true, depthWrite: false,
      }),
    };
    for(const material of Object.values(this.materials)){
      material.onBeforeCompile=shader=>{
        shader.vertexShader="attribute vec2 repeatUv; attribute vec4 atlasRect; varying vec2 vRepeatUv; varying vec4 vAtlasRect;\n"+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>","#include <uv_vertex>\nvRepeatUv=repeatUv; vAtlasRect=atlasRect;");
        shader.fragmentShader="varying vec2 vRepeatUv; varying vec4 vAtlasRect;\n"+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",THREE.ShaderChunk.map_fragment.replace("vMapUv","mix(vAtlasRect.xy,vAtlasRect.zw,fract(vRepeatUv))"));
        // Water faces carry the registry's distinct .72 vertex alpha. Glass, ice and fire retain their own opacity.
        if(material===this.materials.translucent){
          shader.uniforms.waterOpacity=this.waterOpacity;
          shader.fragmentShader="uniform float waterOpacity;\n"+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n#ifdef USE_COLOR_ALPHA\nif(abs(vColor.a-0.72)<0.001) diffuseColor.a *= waterOpacity / 0.72;\n#endif");
        }
      };
      material.customProgramCacheKey=()=>material===this.materials.translucent?"blockxy-repeat-atlas-water-v2":"blockxy-repeat-atlas-v1";
    }
  }

  setVisualQuality(linear:boolean, reflections:boolean, waterOpacity=.72):void{
    this.waterOpacity.value=waterOpacity;
    this.atlasTexture.magFilter=linear?THREE.LinearFilter:THREE.NearestFilter;
    this.atlasTexture.minFilter=linear?THREE.LinearFilter:THREE.NearestFilter;
    this.atlasTexture.needsUpdate=true;
    this.materials.translucent.envMapIntensity=reflections?1:0;
    this.materials.translucent.roughness=reflections?.25:1;
  }
  /** Reconciles visible chunk visuals around the player's current voxel position. */
  updateAroundPlayer(position: THREE.Vector3, renderDistance: number): void {
    if (this.disposed) return;
    const center = voxelToChunk({
      x: Math.floor(position.x+.5),
      y: Math.floor(position.y+.5),
      z: Math.floor(position.z+.5),
    });
    const previous=this.center;
    this.center=center;
    const centerKey = chunkKey(center);
    if (centerKey === this.lastCenterKey && renderDistance === this.lastRenderDistance) {
      this.rebuildDirty();
      this.pump();
      return;
    }
    for(const [k,{group}] of this.rendered){
      const p=group.userData.chunkPosition;
      if(this.activeKeys.has(k)&&(Math.hypot(p.x-center.x,p.z-center.z)>this.detailDistance)!==(Math.hypot(p.x-previous.x,p.z-previous.z)>this.detailDistance))this.enqueue(p);
    }
    this.lastCenterKey = centerKey;
    this.lastRenderDistance = renderDistance;
    const changes = this.streamer.reconcile(center, renderDistance, 1);
    for (const chunkPosition of changes.unload) {
      const key = chunkKey(chunkPosition);
      this.activeKeys.delete(key);this.queue.delete(key);
      this.remove(chunkPosition);
    }
    for (const chunkPosition of changes.load) {
      this.activeKeys.add(chunkKey(chunkPosition));
      if (this.world.getChunk(chunkPosition)) this.enqueue(chunkPosition);
      for (const neighbour of [
        { ...chunkPosition, x: chunkPosition.x - 1 },
        { ...chunkPosition, x: chunkPosition.x + 1 },
        { ...chunkPosition, y: chunkPosition.y - 1 },
        { ...chunkPosition, y: chunkPosition.y + 1 },
        { ...chunkPosition, z: chunkPosition.z - 1 },
        { ...chunkPosition, z: chunkPosition.z + 1 },
      ]) {
        if (this.rendered.has(chunkKey(neighbour)) && this.world.getChunk(neighbour)) {
          this.enqueue(neighbour);
        }
      }
    }
    this.rebuildDirty();
    this.pump();
  }

  /** Rebuilds only dirty chunks currently inside render distance. */
  rebuildDirty(): void {
    if (this.disposed) return;
    for (const position of this.world.consumeDirtyChunks()) {
      if (this.activeKeys.has(chunkKey(position)) && this.world.getChunk(position)) this.enqueue(position);
    }
  }

  async rebuild(position: ChunkPosition): Promise<void> {
    if (this.disposed || !this.world.getChunk(position)) return;
    const key = chunkKey(position);
    const chunk=this.world.getChunk(position)!;
    const revision = chunk.revision;
    const generation=this.generation;
    if (this.pendingRevisions.get(key) === revision) return;
    this.pendingRevisions.set(key, revision);
    const padded = createPaddedChunk(this.world, position);
    // Far chunks use uniform corner shading to merge coplanar runs. Vertex positions stay on the same voxel lattice.
    if(!this.ambientOcclusion||Math.hypot(position.x-this.center.x,position.z-this.center.z)>this.detailDistance)padded[0]|=2048;
    const origin = chunkOrigin(position);
    let mesh: ChunkMesh;
    try {
      mesh = await this.executor.build(padded, this.atlasLayout, (x, y, z) =>
        this.world.getBlock({ x: origin.x + x, y: origin.y + y, z: origin.z + z }),
      );
    } catch {
      if(generation!==this.generation)return;
      if (this.pendingRevisions.get(key) === revision) this.pendingRevisions.delete(key);
      return;
    }
    if(generation!==this.generation)return;
    if (this.pendingRevisions.get(key) === revision) this.pendingRevisions.delete(key);
    if (this.disposed || !this.activeKeys.has(key) || !this.world.getChunk(position)) return;
    if(this.world.getChunk(position)!==chunk){this.enqueue(position);return;}
    const currentRevision = chunk.revision;
    if (currentRevision !== revision) {
      if (this.rendered.get(key)?.revision !== currentRevision) this.enqueue(position);
      return;
    }
    this.removeRendered(key);
    const group = this.createGroup(mesh);
    group.position.set(origin.x - 0.5, origin.y - 0.5, origin.z - 0.5);
    group.userData.chunkPosition = position;
    this.scene.add(group);
    this.rendered.set(key, { group, revision });
  }

  private createGroup(mesh: ChunkMesh): THREE.Group {
    const group = new THREE.Group();
    for (const layer of LAYERS) {
      const buffers = mesh[layer];
      if (buffers.faceCount === 0) continue;
      const object = new THREE.Mesh(geometryFromBuffers(buffers), this.materials[layer]);
      object.castShadow = layer !== "translucent";
      object.receiveShadow = true;
      object.userData.renderLayer = layer;
      group.add(object);
    }
    return group;
  }

  private remove(position: ChunkPosition): void {
    this.removeRendered(chunkKey(position));
  }

  private removeRendered(key: string): void {
    const rendered = this.rendered.get(key);
    if (!rendered) return;
    this.scene.remove(rendered.group);
    rendered.group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.rendered.delete(key);
  }

  getRaycastTargets(): THREE.Mesh[] {
    const targets: THREE.Mesh[] = [];
    for (const { group } of this.rendered.values()) {
      for (const child of group.children) {
        if (child instanceof THREE.Mesh) targets.push(child);
      }
    }
    return targets;
  }

  get bytes(){
    let bytes=0;
    for(const {group} of this.rendered.values())for(const mesh of group.children)if(mesh instanceof THREE.Mesh){
      const g:THREE.BufferGeometry=mesh.geometry;
      for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;
      bytes+=g.index?.array.byteLength??0;
    }
    return bytes;
  }
  get renderedChunkCount(): number {
    return this.rendered.size;
  }

  clear(): void {
    for (const key of [...this.rendered.keys()]) this.removeRendered(key);
    this.generation++;
    this.streamer.clear();
    this.activeKeys.clear();
    this.pendingRevisions.clear();
    this.queue.clear();
    this.lastCenterKey = "";
    this.lastRenderDistance = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.executor.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
    this.atlasTexture.dispose();
  }
}

/** Useful for tests and diagnostics; confirms the expected padded buffer contract. */
export function isPaddedChunk(value: Uint16Array): value is PaddedChunk {
  return value.length === PADDED_CHUNK_WIDTH * PADDED_CHUNK_DEPTH * PADDED_CHUNK_HEIGHT;
}
