import {describe,it,expect} from "vitest";
import {validateCursor,validateBlockAtlas,CURSOR_SIZE,BLOCK_ATLAS_SIZE} from "./texture-custom";
import {validate,defaults} from "./preferences";
function header(size:number){
  const bytes=new Uint8Array(24);bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const view=new DataView(bytes.buffer);view.setUint32(16,size);view.setUint32(20,size);
  return "data:image/png;base64,"+btoa(String.fromCharCode(...bytes));
}
describe("local raster textures",()=>{
  it("rejects external, executable, oversized and wrong-size assets",()=>{
    expect(validateCursor("https://example.com/cursor.png")).toBe("");
    expect(validateCursor("data:image/svg+xml,<svg/>")).toBe("");
    expect(validateCursor(header(BLOCK_ATLAS_SIZE))).toBe("");
    expect(validateBlockAtlas(header(CURSOR_SIZE))).toBe("");
    expect(validateCursor(header(CURSOR_SIZE)+"A".repeat(12000))).toBe("");
  });
  it("retains bounded PNG data and restores built-in pack when custom data is missing",()=>{
    const cursorImage=header(CURSOR_SIZE),blockAtlas=header(BLOCK_ATLAS_SIZE);
    expect(validate({...defaults,cursorImage,blockAtlas,texturePack:"custom"})).toEqual({...defaults,cursorImage,blockAtlas,texturePack:"custom"});
    expect(validate({...defaults,texturePack:"custom",blockAtlas:"bad"}).texturePack).toBe("classic");
  });
});
