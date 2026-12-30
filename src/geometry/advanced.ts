import type { Vec3 } from "../physics/kinematics";
export interface TriangleMesh {positions:Float32Array;indices:Uint32Array}
export function validateMesh(mesh:TriangleMesh):void{
  if(mesh.positions.length%3||mesh.indices.length%3||mesh.positions.some(v=>!Number.isFinite(v))||mesh.indices.some(i=>i>=mesh.positions.length/3))throw new RangeError("Invalid indexed triangle mesh");
}
/** Vertex clustering for untextured surfaces. Degenerate and duplicate triangles are removed. */
export function simplifyMesh(mesh:TriangleMesh,cellSize:number):TriangleMesh{
  validateMesh(mesh);if(!Number.isFinite(cellSize)||cellSize<=0)throw new RangeError("Positive cell size required");
  const groups=new Map<string,number>(),sums:number[][]=[],remap:number[]=[];
  for(let i=0;i<mesh.positions.length;i+=3){
    const p=Array.from(mesh.positions.subarray(i,i+3)),key=p.map(v=>Math.floor(v/cellSize)).join(",");
    let index=groups.get(key);if(index===undefined){index=sums.length;groups.set(key,index);sums.push([0,0,0,0]);}
    const sum=sums[index];for(let j=0;j<3;j++)sum[j]+=p[j];sum[3]++;remap.push(index);
  }
  const positions=new Float32Array(sums.flatMap(s=>s.slice(0,3).map(v=>v/s[3])));
  const indices:number[]=[],seen=new Set<string>();
  for(let i=0;i<mesh.indices.length;i+=3){
    const tri=Array.from(mesh.indices.subarray(i,i+3),v=>remap[v]);
    if(new Set(tri).size!==3)continue;
    const key=tri.slice().sort((a,b)=>a-b).join(",");if(seen.has(key))continue;
    const [a,b,c]=tri.map(v=>positions.subarray(v*3,v*3+3));
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-9)continue;
    seen.add(key);indices.push(...tri);
  }
  return {positions,indices:Uint32Array.from(indices)};
}
export function lodLevel(distance:number,thresholds:readonly number[],previous=0,hysteresis=.1):number{
  let level=Math.min(thresholds.length,Math.max(0,Math.trunc(previous)));
  while(level<thresholds.length&&distance>thresholds[level]*(1+hysteresis))level++;
  while(level>0&&distance<thresholds[level-1]*(1-hysteresis))level--;
  return level;
}
export function deformMesh(mesh:TriangleMesh,transform:(p:Vec3)=>Vec3):TriangleMesh{
  validateMesh(mesh);const positions=new Float32Array(mesh.positions.length);
  for(let i=0;i<positions.length;i+=3){const p=transform({x:mesh.positions[i],y:mesh.positions[i+1],z:mesh.positions[i+2]});positions.set([p.x,p.y,p.z],i);}
  const result={positions,indices:mesh.indices.slice()};validateMesh(result);return result;
}
/** Surface-only fracture: assign faces to their closest seed, remap vertices locally.
 * Does not generate internal cap faces, so fragments are open shells. */
export function fractureMesh(mesh:TriangleMesh,seeds:readonly Vec3[]):TriangleMesh[]{
  validateMesh(mesh);if(!seeds.length||seeds.length>64)throw new RangeError("Provide 1–64 seeds");
  const fragments=seeds.map(()=>({vertices:[] as number[],indices:[] as number[],mapped:new Map<number,number>()}));
  for(let i=0;i<mesh.indices.length;i+=3){
    const ids=Array.from(mesh.indices.subarray(i,i+3));
    const [x,y,z]=[0,1,2].map(axis=>ids.reduce((sum,id)=>sum+mesh.positions[id*3+axis],0)/3);
    let closest=0,best=Infinity;seeds.forEach((s,j)=>{const d=(s.x-x)**2+(s.y-y)**2+(s.z-z)**2;if(d<best){closest=j;best=d;}});
    const f=fragments[closest];
    for(const id of ids){let index=f.mapped.get(id);if(index===undefined){index=f.vertices.length/3;f.mapped.set(id,index);f.vertices.push(...mesh.positions.subarray(id*3,id*3+3));}f.indices.push(index);}
  }
  return fragments.filter(f=>f.indices.length).map(f=>({positions:Float32Array.from(f.vertices),indices:Uint32Array.from(f.indices)}));
}
/** Two-bone linear blend weights along Y. */
export function skinWeights(y:number,joint:number,transition:number):[number,number]{
  const upper=Math.max(0,Math.min(1,(y-joint)/Math.max(.001,transition)+.5));return [1-upper,upper];
}
