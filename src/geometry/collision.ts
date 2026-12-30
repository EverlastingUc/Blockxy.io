import RAPIER from "@dimforge/rapier3d-compat";
import type { MeshBuffers } from "../render/mesher";

/** Static concave triangle collision geometry from the same exposed voxel faces. */
export function collisionMesh(buffers:Pick<MeshBuffers,"positions"|"indices">):RAPIER.ColliderDesc {
  if(buffers.positions.length<9||buffers.positions.length%3!==0||buffers.indices.length<3||buffers.indices.length%3!==0||
      !buffers.positions.every(Number.isFinite)||!buffers.indices.every(i=>i<buffers.positions.length/3))throw new RangeError("Invalid triangle mesh");
  return RAPIER.ColliderDesc.trimesh(buffers.positions,buffers.indices);
}
/** Dynamic convex collision hull; callers supply non-coplanar vertices. */
export function convexHull(points:Float32Array):RAPIER.ColliderDesc {
  if(points.length<12||points.length%3!==0||!points.every(Number.isFinite))throw new RangeError("Invalid convex hull vertices");
  const shape=RAPIER.ColliderDesc.convexHull(points);
  if(!shape)throw new RangeError("Degenerate convex hull");
  return shape;
}
