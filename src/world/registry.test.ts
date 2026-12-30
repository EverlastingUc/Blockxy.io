import { describe, expect, it } from "vitest";
import { BLOCKS, BlockId, getBlockDefinition, blockIdFromKey } from "./registry";

describe("block registry", () => {
  it("assigns stable numeric IDs to original blocks and physics materials", () => {
    expect(BLOCKS).toHaveLength(26);
    expect(blockIdFromKey("grass")).toBe(BlockId.Grass);
    expect(blockIdFromKey("wool")).toBe(BlockId.Wool);
    expect(getBlockDefinition(BlockId.OakLog).texture.top).toBe("oak_log_2");
  });

  it("defines rendering and gameplay properties centrally", () => {
    expect(getBlockDefinition(BlockId.Glass).renderLayer).toBe("translucent");
    expect(getBlockDefinition(BlockId.Water).collidable).toBe(false);
    expect(getBlockDefinition(BlockId.Bedrock).hardness).toBe(-1);
  });

  it("rejects unknown IDs and keys", () => {
    expect(() => getBlockDefinition(999)).toThrow(RangeError);
    expect(() => blockIdFromKey("unknown")).toThrow(RangeError);
  });
});
