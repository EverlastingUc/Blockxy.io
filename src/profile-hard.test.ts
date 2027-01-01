import {describe,expect,it,vi,afterEach} from "vitest";
import {captureQuotaError,isCameraMedia,MAX_CAPTURE_BYTES,MAX_GALLERY_COUNT,type CaptureLibrary} from "./profile-captures";
import {captureDimensions,GameCamera,RECORDING_LIMIT_MS} from "./camera/game-camera";
import {FIRST_PLAY_KEY,nextGameDay,readFirstPlay,recordFirstPlay} from "./profile-game-day";
import {filterCaptures,type ProfileCapture} from "./profile-model";

function fixture(){
  const stored:ProfileCapture[]=[];
  const save=vi.fn(async(kind:ProfileCapture["kind"],blob:Blob)=>{
    const item={id:String(stored.length),kind,blob};stored.push(item);return item;
  });
  const library:CaptureLibrary={list:async()=>stored,save,publish:async()=>{},remove:async()=>{}};
  const notify=vi.fn();
  const drawImage=vi.fn(),stopTrack=vi.fn();
  class Canvas {
    width=1920;height=1080;
    getContext(){return {drawImage};}
    toBlob(callback:(blob:Blob)=>void){callback(new Blob(["capture"],{type:"image/png"}));}
    captureStream(){return {getTracks:()=>[{stop:stopTrack}]};}
  }
  class Recorder {
    static isTypeSupported(){return true;}
    state="inactive";
    mimeType="video/webm";
    ondataavailable:((event:{data:Blob})=>void)|null=null;
    onerror:(()=>void)|null=null;
    onstop:(()=>void)|null=null;
    start(){this.state="recording";}
    stop(){
      this.state="inactive";
      this.ondataavailable?.({data:new Blob(["movie"],{type:"video/webm"})});
      this.onstop?.();
    }
  }
  vi.stubGlobal("HTMLCanvasElement",Canvas);
  vi.stubGlobal("MediaRecorder",Recorder);
  vi.stubGlobal("document",{createElement:()=>new Canvas()});
  const source=new Canvas() as unknown as HTMLCanvasElement;
  const camera=new GameCamera(library,notify);
  return {camera,save,source,drawImage,stopTrack,notify};
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
describe("camera and profile hard foundations",()=>{
  it("fits captures within 1280 by 720 and preserves the viewport aspect",()=>{
    expect(captureDimensions(1920,1080)).toEqual({width:1280,height:720});
    expect(captureDimensions(1080,1920)).toEqual({width:404,height:720});
    expect(captureDimensions(640,480)).toEqual({width:640,height:480});
  });
  it("checks media kind, quota and locally published gallery filtering",()=>{
    const image=new Blob(["image"],{type:"image/png"});
    const item={id:"one",kind:"screenshot" as const,blob:image,published:true};
    expect(isCameraMedia("screenshot",image)).toBe(true);
    expect(isCameraMedia("video",image)).toBe(false);
    expect(isCameraMedia("video",new Blob(["video"],{type:"video/webm;codecs=vp8"}))).toBe(true);
    expect(captureQuotaError([],image)).toBeUndefined();
    expect(captureQuotaError([],new Blob())).toContain("empty");
    expect(captureQuotaError([], {size:MAX_CAPTURE_BYTES+1} as Blob)).toContain("32 MiB");
    expect(captureQuotaError(Array(MAX_GALLERY_COUNT).fill(item),image)).toContain("full");
    expect(filterCaptures([item,{...item,published:false}], "published")).toEqual([item]);
  });
  it("saves a screenshot only after receiving a rendered game frame",async()=>{
    const {camera,source,drawImage,save,notify}=fixture();
    camera.screenshot();expect(camera.busy).toBe(true);expect(save).not.toHaveBeenCalled();
    camera.frame(source,0,false);
    await vi.waitFor(()=>expect(camera.busy).toBe(false));
    expect(drawImage).toHaveBeenCalledWith(source,0,0,1280,720);
    expect(save).toHaveBeenCalledWith("screenshot",expect.any(Blob),"gallery");
    expect(notify).toHaveBeenCalledWith("Screenshot saved to camera gallery.");
  });
  it("starts only during play and finalizes a bounded video when time expires",async()=>{
    const {camera,source,drawImage,save,stopTrack}=fixture();
    camera.start();camera.frame(source,0,false);expect(drawImage).not.toHaveBeenCalled();
    camera.frame(source,10,true);camera.frame(source,100,true);
    expect(drawImage).toHaveBeenCalledTimes(2);
    camera.frame(source,10+RECORDING_LIMIT_MS,true);
    await vi.waitFor(()=>expect(camera.busy).toBe(false));
    expect(save).toHaveBeenCalledWith("video",expect.any(Blob));
    expect(stopTrack).toHaveBeenCalledOnce();
  });
  it("stops recording when paused and cancels a pending capture on context loss",async()=>{
    const {camera,source,save}=fixture();
    camera.start();camera.frame(source,0,true);camera.frame(source,100,false);
    await vi.waitFor(()=>expect(camera.busy).toBe(false));
    camera.screenshot();camera.cancelPending();camera.frame(source,200,true);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("records the first observed entry once and finds the next local calendar anniversary",()=>{
    const map=new Map<string,string>();
    const storage={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);}};
    const first=new Date(2024,1,29,23).getTime();
    expect(readFirstPlay(storage)).toBeUndefined();
    expect(recordFirstPlay(storage,first)).toBe("2024-02-29");
    expect(recordFirstPlay(storage,first+86400000)).toBe("2024-02-29");
    expect(map.get(FIRST_PLAY_KEY)).toBe("2024-02-29");
    expect(nextGameDay("2024-02-29",first)).toBe("2025-02-28");
    expect(nextGameDay("2024-02-29",new Date(2025,2,1).getTime())).toBe("2026-02-28");
    expect(nextGameDay("2024-02-30",first)).toBeUndefined();
  });
});
