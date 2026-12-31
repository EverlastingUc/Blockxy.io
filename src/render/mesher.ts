import { chunkLight } from "./voxel-light";
import { getBlockDefinition, BlockId, type BlockFace, type RenderLayer } from "../world/registry";
import { CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_WIDTH } from "../world/registry";
import { appendQuad, createGeometry, type GeometryArrays } from "../geometry/mesh";
import { atlasUv, textureForFace, type TextureAtlasLayout } from "./atlas";

export interface MeshBuffers {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  readonly faceCount: number;
  readonly repeatUvs: Float32Array;
  readonly atlasRects: Float32Array;
}

export type ChunkMesh = Readonly<Record<RenderLayer, MeshBuffers>>;

type Vertex = readonly [number, number, number];
interface Face {
  readonly direction: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly vertices: readonly [Vertex, Vertex, Vertex, Vertex];
  readonly textureFace: BlockFace;
}

const FACES: readonly Face[] = [
  { direction: [1, 0, 0], normal: [1, 0, 0], vertices: [[1,0,0],[1,1,0],[1,1,1],[1,0,1]], textureFace: "right" },
  { direction: [-1, 0, 0], normal: [-1, 0, 0], vertices: [[0,0,1],[0,1,1],[0,1,0],[0,0,0]], textureFace: "left" },
  { direction: [0, 1, 0], normal: [0, 1, 0], vertices: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], textureFace: "top" },
  { direction: [0, -1, 0], normal: [0, -1, 0], vertices: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], textureFace: "bottom" },
  { direction: [0, 0, 1], normal: [0, 0, 1], vertices: [[1,0,1],[1,1,1],[0,1,1],[0,0,1]], textureFace: "front" },
  { direction: [0, 0, -1], normal: [0, 0, -1], vertices: [[0,0,0],[0,1,0],[1,1,0],[1,0,0]], textureFace: "back" },
];

type LayerBuilder = GeometryArrays & { repeatUvs:number[]; atlasRects:number[] };
const createBuilder = ():LayerBuilder => ({...createGeometry(),repeatUvs:[],atlasRects:[]});

function visibleFace(current: BlockId, neighbour: BlockId): boolean {
  if (neighbour === BlockId.Air) return true;
  const neighbourDefinition = getBlockDefinition(neighbour);
  if ((current===BlockId.Water||current===BlockId.FlowingWater)&&(neighbour===BlockId.Water||neighbour===BlockId.FlowingWater))return false;
  if (neighbourDefinition.renderLayer === "opaque") return false;
  if(getBlockDefinition(current).renderLayer==="opaque")return true;
  return current < neighbour;
}

export function buildChunkMesh(
  raw: (x: number, y: number, z: number) => BlockId,
  atlas: TextureAtlasLayout,
  greedy = false,
): ChunkMesh {
  const sample=(x:number,y:number,z:number)=>(raw(x,y,z)&255) as BlockId;
  const builders: Record<RenderLayer, LayerBuilder> = {
    opaque: createBuilder(),
    cutout: createBuilder(),
    translucent: createBuilder(),
  };

  const dimensions = [CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH];
  const far=!!(raw(-1,-1,-1)&2048);
  const illumination=chunkLight(raw);
  const occludes=(id:BlockId)=>id!==BlockId.Air&&getBlockDefinition(id).renderLayer==="opaque";
  // Corner occlusion samples the three cells immediately outside each face.
  const cornerLight=(face:Face,p:number[]):number[]=>face.vertices.map(vertex=>{
    const axis=face.direction.findIndex(n=>n!==0);
    const tangent=[0,1,2].filter(a=>a!==axis);
    const outside=p.map((n,i)=>n+face.direction[i]);
    const at=(a:number,b:number)=>{
      const q=[...outside];q[tangent[0]]+=a*(vertex[tangent[0]]?1:-1);
      q[tangent[1]]+=b*(vertex[tangent[1]]?1:-1);
      return Number(occludes(sample(q[0],q[1],q[2])));
    };
    const a=at(1,0),b=at(0,1),c=at(1,1);
    return a&&b?0:3-a-b-c;
  });
  const emit = (face:Face, id:BlockId, origin:number[], width:number, height:number, uAxis:number, vAxis:number,light:number[]) => {
    const definition=getBlockDefinition(id), builder=builders[definition.renderLayer];
    const tile=atlas.get(textureForFace(definition,face.textureFace));
    if(!tile)throw new Error(`Missing atlas tile: ${textureForFace(definition,face.textureFace)}`);
    const uv=atlasUv(tile);
    const vertices=face.vertices.map(v=>v.map((n,axis)=>n*(axis===uAxis?width:axis===vAxis?height:1)) as unknown as Vertex) as unknown as Face["vertices"];
    const water=id===BlockId.Water||id===BlockId.FlowingWater;
    const lava=id===BlockId.Lava||id===BlockId.FlowingLava;
    if(water||lava){
      for(let i=0;i<4;i++){
        const vertex=vertices[i];if(!vertex[1])continue;
        let sum=0,count=0,covered=false;
        for(const dx of [-1,0])for(const dz of [-1,0]){
          const x=origin[0]+vertex[0]+dx,z=origin[2]+vertex[2]+dz,y=origin[1];
          const same=(id:number)=>water?id===13||id===22:id===21||id===23;
          if(same(sample(x,y+1,z)))covered=true;
          const packed=raw(x,y,z);
          if(same(packed&255)){sum+=((packed>>8)&7)||7;count++;}
        }
        (vertex as unknown as number[])[1]=covered?1:.14+.11*sum/Math.max(1,count);
      }
    }
    appendQuad(builder,vertices,face.normal,uv,{x:origin[0],y:origin[1],z:origin[2]},definition.opacity??1);
    for(let i=0;i<4;i++){
      const outside=origin.map((n,a)=>n+face.direction[a]);
      const level=illumination(outside[0],outside[1],outside[2]);
      const shade=(.55+.15*light[i])*(.25+.75*level/15),base=builder.colors.length-16+i*4;
      builder.colors[base]=shade;builder.colors[base+1]=shade;builder.colors[base+2]=shade;
    }
    // UV orientation follows the face vertex order, including reversed world axes.
    const along=(a:Vertex,b:Vertex)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
    const w=along(vertices[0],vertices[1]), h=along(vertices[1],vertices[2]);
    builder.repeatUvs.push(0,0,w,0,w,h,0,h);
    for(let i=0;i<4;i++)builder.atlasRects.push(tile.u0,tile.v1,tile.u1,tile.v0);
  };
  const planes=FACES.map(face=>{
    const axis=face.direction.findIndex(n=>n!==0),uAxis=(axis+1)%3,vAxis=(axis+2)%3;
    const w=dimensions[uAxis],h=dimensions[vAxis];
    return {face,axis,uAxis,vAxis,w,h,mask:new Uint32Array(dimensions[axis]*w*h)};
  });
  // Sample each occupied voxel once rather than traversing the volume six times.
  for(let y=0;y<CHUNK_HEIGHT;y++)for(let z=0;z<CHUNK_DEPTH;z++)for(let x=0;x<CHUNK_WIDTH;x++){
    const id=sample(x,y,z);
    if(id===BlockId.Air)continue;
    const p=[x,y,z];
    for(const {face,axis,uAxis,vAxis,w,h,mask} of planes){
      const neighbour=sample(x+face.direction[0],y+face.direction[1],z+face.direction[2]);
      if(visibleFace(id,neighbour)){
        const light=far?[3,3,3,3]:cornerLight(face,p);
        const packed=light.reduce((n,l,i)=>n|(l<<(i*2)),0);
        const q=p.map((n,i)=>n+face.direction[i]);
        const level=illumination(q[0],q[1],q[2]);
        mask[p[axis]*w*h+p[uAxis]+w*p[vAxis]]=id|(packed<<8)|(level<<16);
      }
    }
  }
  for(const {face,axis,uAxis,vAxis,w,h,mask} of planes) {
    for(let plane=0;plane<dimensions[axis];plane++){
      const offset=plane*w*h;
      for(let v=0;v<h;v++)for(let u=0;u<w;u++){
        const value=mask[offset+u+w*v],id=(value&255) as BlockId;
        if(!id)continue;
        const light=Array.from({length:4},(_,i)=>(value>>(8+i*2))&3);
        const uniform=light.every(n=>n===light[0]);
        let width=1,height=1;
        // Keep translucent faces individual for sorting. Merge matching opaque/cutout block IDs only.
        if(greedy&&id!==21&&id!==23&&uniform&&getBlockDefinition(id).renderLayer!=="translucent"){
          while(u+width<w&&mask[offset+u+width+w*v]===value)width++;
          outer:while(v+height<h){
            for(let x=0;x<width;x++)if(mask[offset+u+x+w*(v+height)]!==value)break outer;
            height++;
          }
        }
        const origin=[0,0,0];origin[axis]=plane;origin[uAxis]=u;origin[vAxis]=v;
        emit(face,id,origin,width,height,uAxis,vAxis,light);
        for(let dy=0;dy<height;dy++)for(let dx=0;dx<width;dx++)mask[offset+u+dx+w*(v+dy)]=0;
      }
    }
  }

  const result = {} as Record<RenderLayer, MeshBuffers>;
  for (const layer of ["opaque", "cutout", "translucent"] as const) {
    const builder = builders[layer];
    result[layer] = {
      positions: new Float32Array(builder.positions),
      normals: new Float32Array(builder.normals),
      uvs: new Float32Array(builder.uvs),
      colors: new Float32Array(builder.colors),
      indices: new Uint32Array(builder.indices),
      faceCount: builder.faces,
      repeatUvs:new Float32Array(builder.repeatUvs),
      atlasRects:new Float32Array(builder.atlasRects),
    };
  }
  return result;
}
