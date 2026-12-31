import { describe,it,expect } from "vitest";
import { chunkLight } from "./voxel-light";
import { BlockId } from "../world/registry";
describe("padded voxel lighting",()=>{
  it("blocks direct sky under roofs and spreads light from fire",()=>{
    const light=chunkLight((x,y,z)=>y===8&&x>=0&&x<=8&&z>=0&&z<=8?BlockId.Stone:x===4&&y===2&&z===4?BlockId.Fire:BlockId.Air);
    expect(light(4,2,4)).toBe(15);
    expect(light(5,2,4)).toBeGreaterThanOrEqual(14);
    expect(light(4,12,4)).toBe(15);
  });
});
