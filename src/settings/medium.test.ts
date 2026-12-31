import {describe,it,expect} from "vitest";
import {keyDefaults,changeBinding,resolveKey,validateBindings} from "./input";
import {controlStyle,hotbarGeometry,defaultLayout,defaultProfiles,joystickVector,validateLayout,validateProfiles} from "./hud-layout";
import {defaults,validate,loadPreferences,savePreferences} from "./preferences";
describe("remappable input",()=>{
  it("remaps physical codes to canonical actions and retires old controls",()=>{
    const next=changeBinding({...keyDefaults},"KeyW","ArrowUp")!;
    expect(resolveKey(next,"ArrowUp")).toBe("KeyW");
    expect(resolveKey(next,"KeyW")).toBe("");
    expect(resolveKey(next,"ControlRight")).toBe("ControlLeft");
    expect(resolveKey(next,"KeyS",true)).toBe("Save");
    expect(resolveKey(next,"KeyS")).toBe("KeyS");
  });
  it("rejects conflicts, invalid bindings and reserved lab controls",()=>{
    expect(changeBinding({...keyDefaults},"KeyW","KeyA")).toBeUndefined();
    expect(changeBinding({...keyDefaults},"KeyW","KeyB")).toBeUndefined();
    expect(changeBinding({...keyDefaults},"Break","Mouse2")).toBeUndefined();
    expect(changeBinding({...keyDefaults},"Save","KeyU")).toBeUndefined();
    expect(changeBinding({...keyDefaults},"Place","Mouse1")?.Place).toBe("Mouse1");
    expect(validateBindings({...keyDefaults,KeyW:"KeyA"})).toEqual(keyDefaults);
  });
  it("preserves valid swapped actions and shortcut changes",()=>{
    const b=validateBindings({...keyDefaults,KeyW:"KeyS",KeyS:"KeyW",Save:"Ctrl+KeyU"});
    expect(resolveKey(b,"KeyS")).toBe("KeyW");
    expect(resolveKey(b,"KeyU",true)).toBe("Save");
    expect(resolveKey(b,"KeyS",true)).toBe("KeyW");
  });
});
describe("mobile HUD placement",()=>{
  it("bounds corrupt values, preserves visibility of essential controls",()=>{
    const h=validateLayout({mine:{x:2,y:-1,size:999,opacity:0,visible:false},rotate:{visible:false,locked:true}});
    expect(h.mine).toMatchObject({x:1,y:0,size:150,opacity:20,visible:true});
    expect(h.rotate).toMatchObject({visible:false,locked:true});
    expect(validateProfiles([])).toEqual(defaultProfiles());
  });
  it("mirrors handedness and bounds controls on portrait and landscape screens",()=>{
    expect(defaultLayout(true).joystick.x).toBeCloseTo(1-defaultLayout().joystick.x);
    const p={...defaultLayout().mine,x:1,y:0,size:150};
    expect(controlStyle(p,300,600)).toMatchObject({left:"243px",top:"57px",width:"114px"});
    expect(controlStyle(p,900,400)).toMatchObject({left:"825px",top:"75px"});
  });
  it("clamps the hotbar to narrow screens",()=>{
    const g=hotbarGeometry({...defaultLayout().hotbar,x:1,y:1},320,640,480,52);
    expect(g.w).toBeCloseTo(320);expect(g.x).toBeCloseTo(160);expect(g.y+g.h/2).toBeCloseTo(640);
  });
  it("normalizes analog movement including diagonals",()=>{
    expect(joystickVector(0,0,40)).toEqual({x:0,y:0});
    const v=joystickVector(40,40,40);
    expect(Math.hypot(v.x,v.y)).toBeCloseTo(1);
    expect(joystickVector(20,0,40)).toEqual({x:.5,y:0});
  });
  it("serializes profiles and preferences and migrates old scalar records",()=>{
    const data=validate({...defaults,hudActive:99,hudProfiles:[{name:"Custom",layout:defaultLayout(true)}],bindings:{...keyDefaults,KeyW:"ArrowUp"},fpsLimit:999,chunkBudget:0});
    expect(data.hudActive).toBe(0);expect(data.fpsLimit).toBe(144);expect(data.chunkBudget).toBe(1);
    let record="";const storage={getItem:()=>record,setItem:(_k:string,v:string)=>{record=v;}};
    expect(savePreferences(storage,data)).toBe(true);expect(loadPreferences(storage)).toEqual(data);
    record=JSON.stringify({version:1,preferences:{fov:90}});expect(loadPreferences(storage).hudProfiles).toEqual(defaultProfiles());expect(loadPreferences(storage).fov).toBe(90);
  });
});
