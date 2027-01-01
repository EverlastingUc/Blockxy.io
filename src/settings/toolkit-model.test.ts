import {describe,it,expect} from "vitest";
import {TOOL_IDS,validateToolkitOrder,swapTool,formatStopwatch} from "./toolkit-model";
import {validate,defaults} from "./preferences";
import {bindingAllowed,changeBinding,keyDefaults} from "./input";
describe("native toolkit",()=>{
  it("normalizes invalid, duplicate and missing slots",()=>{
    expect(validateToolkitOrder(["paint","paint","bad","display"])).toEqual(["paint",...TOOL_IDS.filter(id=>id!=="paint")]);
    expect(validateToolkitOrder(null)).toEqual([...TOOL_IDS]);
  });
  it("swaps two slots and persists valid preferences",()=>{
    const next=swapTool(TOOL_IDS,0,1);
    expect(next[0]).toBe("paint");expect(next[1]).toBe("stopwatch");
    expect(validate({...defaults,toolkitOrder:next}).toolkitOrder).toEqual(next);
    expect(swapTool(next,-1,99)).toEqual(next);
  });
  it("reserves J and keeps Super Zoom separate",()=>{
    expect(bindingAllowed("Zoom","KeyJ")).toBe(false);
    expect(changeBinding({...keyDefaults},"Zoom","KeyN")?.Zoom).toBe("KeyN");
    expect(TOOL_IDS).toEqual(["stopwatch","paint","notepad","keyboard"]);
  });
  it("formats elapsed time with centiseconds",()=>{
    expect(formatStopwatch(0)).toBe("00:00:00");
    expect(formatStopwatch(61234)).toBe("01:01:23");
  });
});
