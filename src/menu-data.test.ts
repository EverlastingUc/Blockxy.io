import {describe, expect, it, vi} from "vitest";
import {decodeAvatar, emptyProfile, listSavedWorlds, mergeWorldEntries, PROFILE_KEY, readProfile, validateProfile, WORLD_KEY_PREFIX, writeProfile} from "./menu-data";

describe("local profile and saved worlds", () => {
  it("validates profile records, rejects non-raster URLs and bounds text", () => {
    expect(validateProfile({name:"  Ever\n ",avatar:"https://example.org/a.png"})).toEqual({name:"Ever",avatar:""});
    expect(validateProfile({name:"a".repeat(80),avatar:"data:image/svg+xml;base64,YQ=="})).toEqual({name:"a".repeat(32),avatar:""});
    expect(validateProfile({avatar:"data:image/jpeg;base64,YQ=="}).avatar).toBe("data:image/jpeg;base64,YQ==");
    expect(validateProfile({avatar:"data:image/jpeg;base64,"+"a".repeat(100000)}).avatar).toBe("");
  });
  it("round trips versioned local preferences and reports corrupt or unavailable storage", () => {
    let value="";
    const storage={getItem:()=>value,setItem:(key:string,v:string)=>{expect(key).toBe(PROFILE_KEY);value=v;}};
    expect(writeProfile(storage,{name:" Ever ",avatar:""})).toBe(true);
    expect(readProfile(storage)).toEqual({name:"Ever",avatar:""});
    expect(readProfile({getItem:()=>"{invalid"})).toEqual(emptyProfile);
    expect(readProfile({getItem:()=>JSON.stringify({version:5,profile:{name:"wrong"}})})).toEqual(emptyProfile);
    expect(writeProfile({setItem:()=>{throw Error();}},emptyProfile)).toBe(false);
  });
  it("retains optional local bio and language without altering legacy records", () => {
    expect(validateProfile({name:"Ever",bio:"  A\nB  ",language:"Hindi"})).toEqual({name:"Ever",avatar:"",bio:"A\nB",languages:["Hindi"]});
    expect(validateProfile({bio:"x".repeat(450), language:"unknown"})).toEqual({name:"",avatar:"",bio:"x".repeat(150)});
  });
  it("migrates v1 language and preserves local presence and links in v2", () => {
    let raw = JSON.stringify({version:1,profile:{name:"Ever",avatar:"",language:"Hindi"}});
    const storage = {getItem:()=>raw,setItem:(_key:string,value:string)=>{raw=value;}};
    const old = readProfile(storage);
    expect(old.languages).toEqual(["Hindi"]);
    expect(writeProfile(storage,{...old,languages:["Hindi","English"],presence:"idle",socialLinks:{Reddit:"https://www.reddit.com/user/ever/"}})).toBe(true);
    expect(JSON.parse(raw).version).toBe(2);
    expect(readProfile(storage)).toEqual({name:"Ever",avatar:"",languages:["English","Hindi"],presence:"idle",socialLinks:{Reddit:"https://www.reddit.com/user/ever/"}});
  });
  it("rejects disallowed types and oversized avatar files before decoding", async () => {
    await expect(decodeAvatar({type:"image/svg+xml",size:10} as File)).rejects.toThrow("PNG");
    await expect(decodeAvatar({type:"image/png",size:3e6} as File)).rejects.toThrow("2 MiB");
  });
  it("crops a decoded raster to a bounded square and closes its bitmap", async () => {
    const close=vi.fn(),drawImage=vi.fn(),fillRect=vi.fn();
    const image={width:200,height:100,close};
    const canvas={width:0,height:0,getContext:()=>({drawImage,fillRect,fillStyle:""}),toDataURL:()=> "data:image/jpeg;base64,YQ=="};
    vi.stubGlobal("createImageBitmap",async()=>image);
    vi.stubGlobal("document",{createElement:()=>canvas});
    try {
      expect(await decodeAvatar({type:"image/png",size:100} as File)).toBe("data:image/jpeg;base64,YQ==");
      expect([canvas.width,canvas.height]).toEqual([128,128]);
      expect(drawImage).toHaveBeenCalledWith(image,50,0,100,100,0,0,128,128);
      expect(close).toHaveBeenCalledOnce();
    } finally {vi.unstubAllGlobals();}
  });
  it("deduplicates actual seed keys and ignores previous and malformed entries", () => {
    expect(mergeWorldEntries([
      WORLD_KEY_PREFIX+"one",WORLD_KEY_PREFIX+encodeURIComponent("天空"),
      WORLD_KEY_PREFIX+"%ZZ","other","blockxy.world.v3:",
    ],["one","two",["previous","old"],"  invalid",42])).toEqual([
      {seed:"one",local:true,checkpoint:true},{seed:"two",local:false,checkpoint:true},{seed:"天空",local:true,checkpoint:false}
    ]);
  });
  it("returns local entries if checkpoint storage fails and reports partial access", async () => {
    const storage={length:2,key:(i:number)=>[WORLD_KEY_PREFIX+"one","ignored"][i]};
    expect(await listSavedWorlds(storage,async()=>{throw Error();})).toEqual({entries:[{seed:"one",local:true,checkpoint:false}],partial:true});
    expect(await listSavedWorlds({get length():number{throw Error();},key:()=>null},async()=>["two"])).toEqual({entries:[{seed:"two",local:false,checkpoint:true}],partial:true});
  });
  it("bounds a stuck checkpoint listing", async () => {
    vi.useFakeTimers();
    try {
      const result=listSavedWorlds({length:0,key:()=>null},()=>new Promise(()=>{}));
      await vi.advanceTimersByTimeAsync(4000);
      expect(await result).toEqual({entries:[],partial:true});
    } finally {vi.useRealTimers();}
  });
});
