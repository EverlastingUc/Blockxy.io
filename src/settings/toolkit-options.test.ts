import {describe,it,expect} from "vitest";
import {validateKeyboardLayout,validateTrailOptions,visualKeys,clickEffects,rasterData} from "./toolkit-options";
import {defaults,validate,exportPreferences,importPreferences} from "./preferences";
import {validatePaintProject} from "./toolkit-paint";
describe("advanced toolkit",()=>{
 it("supports the full alphanumeric keyboard and bounded draggable positions",()=>{
  expect(visualKeys).toHaveLength(51);
  const result=validateKeyboardLayout({keys:["KeyW","KeyW","KeyQ","arbitrary"],positions:{KeyW:{x:4,y:-2},KeyQ:{x:NaN,y:1},bad:{x:0,y:0}}});
  expect(result.keys).toEqual(["KeyQ","KeyW"]);expect(result.positions).toEqual({KeyW:{x:1,y:0}});
  expect(validateKeyboardLayout({keys:[]}).keys).toEqual([]);
 });
 it("validates all per-effect colors independently and caps emoji",()=>{
  const options=validateTrailOptions({emojis:["x","✨","✨",...Array.from({length:30},(_,i)=>String.fromCodePoint(0x1f600+i))],colors:{ripple:{color:"invalid",gradient:true,start:"#123456",end:"#abcdef"}}});
  expect(options.emojis).toHaveLength(15);expect(options.emojis).not.toContain("x");expect(Object.keys(options.colors)).toEqual([...clickEffects]);expect(options.colors.ripple).toEqual({color:"#38c9ee",gradient:true,start:"#123456",end:"#abcdef"});expect(options.colors.blast.gradient).toBe(false);
 });
 it("round-trips advanced preferences and bounds user input",()=>{
  const value=validate({...defaults,paintSize:200,paintOpacity:-10,paintBrush:"spray",paintTool:"hexagon",trailSize:999,trailLength:999,trailMode:"swirl",trailFade:100,keyboardTheme:"ocean",keyboardLayout:{keys:["KeyA"],positions:{KeyA:{x:.5,y:.2}}},trailOptions:{emojis:["🔥"],colors:{}}});
  expect(value.paintSize).toBe(100);expect(value.paintOpacity).toBe(0);expect(value.trailSize).toBe(100);expect(value.trailLength).toBe(100);expect(value.trailFade).toBe(99.5);expect(importPreferences(exportPreferences(value))).toEqual(value);
 });
 it("rejects external and non-raster project image data",()=>{
  expect(rasterData("https://example.com/pic.png")).toBe(false);expect(rasterData("data:image/svg+xml;base64,AAAA")).toBe(false);
  expect(()=>validatePaintProject({format:"blockxy-paint",version:1,drawing:"https://example.com"})).toThrow();
  expect(validatePaintProject({format:"blockxy-paint",version:1,drawing:"data:image/png;base64,AAAA",image:"",position:{x:-3,y:Infinity},size:{x:10000,y:10}}).position).toEqual({x:0,y:0});
 });
});
