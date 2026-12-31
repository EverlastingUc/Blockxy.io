import {describe,it,expect} from "vitest";
import {ACTIVITY_KEY,activityDays,activityLevel,dayKey,readActivity,recordPlay} from "./profile-activity";
import {filterShop,shopCategories} from "./shop";
describe("profile activity and shop",()=>{
  it("records completed game entries, retains counts and renders a bounded year",()=>{
    const data=new Map<string,string>();const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
    const now=new Date(2026,11,31,12);recordPlay(storage,now);recordPlay(storage,now);
    const daily=readActivity(storage),days=activityDays(daily,now);
    expect(daily[dayKey(now)]).toBe(2);expect(days.at(-1)?.count).toBe(2);
    expect(days.length).toBeGreaterThanOrEqual(365);expect(days.length).toBeLessThanOrEqual(371);
    expect(activityLevel(2)).toBe(1);expect(activityLevel(10)).toBe(4);
    data.set(ACTIVITY_KEY,'{"invalid":99,"2026-12-31":-1}');expect(readActivity(storage)).toEqual({});
  });
  it("exposes wardrobe categories and filters real inventory",()=>{
    expect(shopCategories).toContain("Bottom");expect(shopCategories).toContain("Top");
    const items=[{id:"a",name:"A",category:"Top" as const,image:"a.png",owned:true},{id:"b",name:"B",category:"Bottom" as const,image:"b.png",wishlisted:true}];
    expect(filterShop(items,"All","Owned")).toEqual([items[0]]);
    expect(filterShop(items,"Top","Wishlist")).toEqual([]);
    expect(filterShop(items,"Bottom","Wishlist")).toEqual([items[1]]);
  });
});
