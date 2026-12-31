import {describe,expect,it} from "vitest";
import {ClickWindow,CpsSession} from "./menu-activities";
import {activeEvents,calendarDays} from "./menu-events";
import {validate} from "./settings/preferences";
describe("menu activities",()=>{
  it("counts actual clicks in a bounded one second window",()=>{
    const c=new ClickWindow();c.record(0);c.record(500);c.record(999);
    expect(c.count(999)).toBe(3);expect(c.count(1000)).toBe(2);expect(c.count(2000)).toBe(0);
  });
  it("ends a timed click test exactly at the duration boundary",()=>{
    const c=new CpsSession(1);
    for(let i=0;i<10;i++)expect(c.click(100+i*100)).toBe(true);
    expect(c.click(1100)).toBe(false);expect(c.result(1200)).toBe(10);expect(c.elapsed(1200)).toBe(1);
  });
  it("renders leap months and selects only currently active events",()=>{
    expect(calendarDays(2024,1).filter(d=>d!==null)).toHaveLength(29);
    expect(calendarDays(2025,1).filter(d=>d!==null)).toHaveLength(28);
    const events=[{id:"a",title:"Event",image:"/event.webp",description:"",starts:"2027-01-01T00:00:00Z",ends:"2027-01-02T00:00:00Z"}];
    expect(activeEvents(events,Date.parse(events[0].starts))).toHaveLength(1);
    expect(activeEvents(events,Date.parse(events[0].ends))).toHaveLength(0);
  });
  it("validates and migrates display and privacy settings",()=>{
    expect(validate({theme:"dark",ping:true,cps:true,allowFriendRequests:false})).toMatchObject({theme:"dark",ping:true,cps:true,allowFriendRequests:false});
    expect(validate({theme:"invalid"})).toMatchObject({theme:"light",ping:false,cps:false,allowFriendRequests:true});
  });
});
