import {describe,it,expect} from "vitest";
import {decodeHud,encodeHud,History,overlaps,snap} from "./hud-share";
import {defaultProfiles} from "./hud-layout";
import {defaults,exportPreferences,importPreferences,loadPreferences,profileForDevice,validate} from "./preferences";
import {PadEdges,padDefaults,remapPad,stick,validatePad} from "./gamepad";
import {followDistance,recommendedTier} from "./camera-quality";
import {Quality,MIB} from "../world/quality";

describe("hard settings foundation",()=>{
  it("shares HUD and optional sensitivity without losing Unicode or visibility",()=>{
    const profile=defaultProfiles()[0];profile.name="अभ्यास";profile.layout.camera.visible=false;profile.layout.jump.locked=true;
    const sensitivity={touchSensitivity:80,touchHorizontal:100,touchVertical:120};
    expect(decodeHud(encodeHud(profile,sensitivity))).toEqual({profile,sensitivity});
    expect(decodeHud(encodeHud(profile)).sensitivity).toBeUndefined();
    expect(()=>decodeHud("BXY1.bad")).toThrow();
    expect(()=>decodeHud("BXY2.abc")).toThrow();
  });
  it("supports bounded undo redo, snapping and overlap checks",()=>{
    const h=new History<number>(2);h.record(0);h.record(1);h.record(2);
    expect(h.undo(3)).toBe(2);expect(h.undo(2)).toBe(1);expect(h.undo(1)).toBeUndefined();
    expect(h.redo(1)).toBe(2);h.record(2);expect(h.canRedo).toBe(false);
    expect(snap(.472,true,[.48])).toBe(.48);expect(snap(.42,true)).toBe(.4);
    expect([...overlaps([{id:"a",x:0,y:0,w:2,h:2},{id:"b",x:1,y:0,w:2,h:2},{id:"c",x:10,y:0,w:2,h:2}])]).toEqual(["a","b"]);
  });
  it("validates controller bindings and radial stick response",()=>{
    expect(validatePad({...padDefaults,jump:1})).toEqual(padDefaults);
    expect(remapPad({...padDefaults},"jump",1)).toBeUndefined();
    expect(remapPad({...padDefaults},"jump",20)?.jump).toBe(20);
    expect(stick(.05,.05,.15,1)).toEqual({x:0,y:0});
    expect(stick(.5,0,0,2).x).toBe(.25);
    expect(Math.hypot(...Object.values(stick(1,1,.1,1)))).toBeCloseTo(1);
  });
  it("emits controller edges and releases on disconnect",()=>{
    const e=new PadEdges(),events:string[]=[];
    const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}));
    const dispatch=(a:string,on:boolean)=>events.push(a+":"+on);
    buttons[0].value=1;e.update({buttons},padDefaults,.55,dispatch);e.update({buttons},padDefaults,.55,dispatch);
    buttons[7].value=.5;e.update({buttons},padDefaults,.55,dispatch);
    buttons[7].value=.8;e.update({buttons},padDefaults,.55,dispatch);e.clear(dispatch);e.clear(dispatch);
    expect(events).toEqual(["jump:true","break:true","jump:false","break:false"]);
  });
  it("prevents camera extension through obstacles and eases recovery",()=>{
    expect(followDistance(4,4,1,.016,18)).toBe(1);
    expect(followDistance(1,4,4,.016,18)).toBeGreaterThan(1);
    expect(followDistance(1,4,4,.016,18)).toBeLessThan(4);
    expect(followDistance(4,0,4,.016,0)).toBe(0);
    expect(recommendedTier(4,8,8192)).toBe("Low");expect(recommendedTier(8,8,8192)).toBe("High");
  });
  it("degrades quality on memory pressure and recovers with hysteresis",()=>{
    const q=new Quality();const window=(duration:number,bytes:number)=>{for(let i=0;i<120;i++)q.record(duration,bytes,60,48,4);};
    window(.04,60*MIB);expect(q.pressure).toBe(true);expect(q.limit).toBe(10);expect(q.scale).toBe(.9);
    window(.016,20*MIB);expect(q.scale).toBe(.9);window(.016,20*MIB);expect(q.scale).toBe(.95);
    q.reset();expect(q.limit).toBe(12);expect(q.pressure).toBe(false);
  });
  it("migrates old records and validates profiles, device layouts and per-world overrides",()=>{
    expect(loadPreferences({getItem:()=>JSON.stringify({version:1,preferences:{fov:95}})}).fov).toBe(95);
    const p=validate({...defaults,hudDevices:{portrait:1,landscape:2,tablet:99},settingsProfiles:[{name:"Test",values:{fov:95}}],worldPreferences:[{seed:"a",mode:"creative",autosave:23,distance:99},{seed:"a",mode:"survival",autosave:0,distance:2}]});
    expect(profileForDevice(p,400,800).name).toBe("Layout 2");expect(profileForDevice(p,800,400).name).toBe("Layout 3");
    expect(profileForDevice(p,800,900).name).toBe("Layout 1");
    expect(p.worldPreferences).toEqual([{seed:"a",mode:"creative",autosave:25,distance:12}]);
    expect(p.settingsProfiles[0].values.fov).toBe(95);
    expect(importPreferences(exportPreferences(p))).toEqual(p);
    expect(()=>importPreferences('{"format":"blockxy-settings","version":99}')).toThrow();
  });
});
