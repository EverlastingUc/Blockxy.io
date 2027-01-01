import {describe,it,expect} from "vitest";
import {defaults,scalarDefaults,fields,categories,loadPreferences,savePreferences,validate,presetName,presets,SETTINGS_KEY} from "./preferences";
describe("settings preferences",()=>{
  it("has one descriptor for every preference",()=>{
    expect(new Set(fields.map(f=>f.key)).size).toBe(fields.length);
    expect(fields.map(f=>f.key).sort()).toEqual(Object.keys(scalarDefaults).sort());
    expect(categories.length).toBe(19);
    expect(categories.map(c=>c.name)).toContain("Toolkit");
    expect(categories.map(c=>c.name)).not.toContain("Stopwatch");
    expect(categories.find(c=>c.name==="Toolkit")?.fields.map(f=>f.key)).toEqual(expect.arrayContaining(["paintSize","noteFontSize","keyboardScale"]));
    expect(categories.find(c=>c.name==="Mouse Trail")?.fields.map(f=>f.key)).toContain("trailEnabled");
    expect(categories.find(c=>c.name==="Social")?.fields.map(f=>f.key)).toContain("allowFriendRequests");
  });
  it("bounds and quantizes numbers and rejects invalid values",()=>{
    expect(validate({renderDistance:100,resolution:63,fov:NaN,master:-9,shadows:"false",crosshairColor:"bad",crosshairShape:"invalid"})).toEqual({...defaults,renderDistance:12,resolution:65,master:0});
  });
  it("restores validated values and ignores unknown fields",()=>{
    let record="";
    const storage={setItem:(key:string,value:string)=>{expect(key).toBe(SETTINGS_KEY);record=value;},getItem:()=>record};
    const expected={...defaults,fov:92,shadows:false,crosshairColor:"#11aa22",crosshairShape:"ring"};
    expect(savePreferences(storage,expected)).toBe(true);
    expect(loadPreferences(storage)).toEqual(expected);
    expect(validate({...expected,unknown:10})).toEqual(expected);
  });
  it("recovers from corrupt or future records and denied storage",()=>{
    expect(loadPreferences({getItem:()=>"{bad"})).toEqual(defaults);
    expect(loadPreferences({getItem:()=>JSON.stringify({version:99,preferences:{fov:100}})})).toEqual(defaults);
    expect(loadPreferences({getItem:()=>{throw Error();}})).toEqual(defaults);
    expect(savePreferences({setItem:()=>{throw Error();}},defaults)).toBe(false);
  });
  it("presets derive their name from actual graphics values",()=>{
    for(const [name,preset] of Object.entries(presets))expect(presetName({...defaults,...preset})).toBe(name);
    expect(presetName({...defaults,resolution:95})).toBe("Custom");
  });
});
