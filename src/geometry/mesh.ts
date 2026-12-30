import type { Vec3 } from "../physics/kinematics";

export type Point3 = readonly [number, number, number];
export type Quad = readonly [Point3, Point3, Point3, Point3];
export type UVQuad = readonly [number, number, number, number, number, number, number, number];
export interface GeometryArrays {
  positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[]; faces: number;
}
export const createGeometry = (): GeometryArrays => ({
  positions: [], normals: [], uvs: [], colors: [], indices: [], faces: 0,
});
/** Four vertices, two consistently wound triangles, one normal per vertex. */
export function appendQuad(
  mesh: GeometryArrays, vertices: Quad, normal: Point3, uv: UVQuad,
  origin: Vec3, opacity = 1,
): void {
  const base = mesh.positions.length / 3;
  for (const v of vertices) {
    mesh.positions.push(origin.x+v[0], origin.y+v[1], origin.z+v[2]);
    mesh.normals.push(...normal);
    mesh.colors.push(1, 1, 1, opacity);
  }
  mesh.uvs.push(...uv);
  mesh.indices.push(base, base+1, base+2, base, base+2, base+3);
  mesh.faces++;
}
export function bounds(points: readonly Point3[]): { min: Point3; max: Point3 } | null {
  if (!points.length) return null;
  const min: [number,number,number] = [...points[0]];
  const max: [number,number,number] = [...points[0]];
  for (const p of points) for (let i=0;i<3;i++) {
    min[i]=Math.min(min[i],p[i]); max[i]=Math.max(max[i],p[i]);
  }
  return { min, max };
}
