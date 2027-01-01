import {afterEach,describe,expect,it,vi} from "vitest";
import {closeMenuImmediately,closeMenuPage,isMenuClosing} from "./menu-transition";

function harness(reduce=false,page=true){
  let resolve!:()=>void;
  const finished=new Promise<void>(done=>{resolve=done;});
  const cancel=vi.fn();
  const attributes=new Set(page?["data-page"]:[]);
  const dialog={
    open:true,inert:false,
    hasAttribute:(key:string)=>attributes.has(key),
    setAttribute:(key:string)=>attributes.add(key),
    removeAttribute:(key:string)=>attributes.delete(key),
    close:vi.fn(()=>{dialog.open=false;}),
    animate:vi.fn(()=>({finished,cancel})),
  };
  vi.stubGlobal("matchMedia",()=>({matches:!reduce}));
  vi.stubGlobal("document",{body:{classList:{contains:()=>false}}});
  vi.stubGlobal("getComputedStyle",()=>({clipPath:"circle(80px at 20px 30px)",opacity:"0.9",getPropertyValue:(key:string)=>key==="--reveal-x"?"20px":"30px"}));
  return {dialog,element:dialog as unknown as HTMLDialogElement,attributes,resolve,cancel};
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

describe("page conceal",()=>{
  it("preserves content until the animation completes and ignores repeated requests",async()=>{
    const {dialog,element,attributes,resolve}=harness();
    closeMenuPage(element);closeMenuPage(element);
    expect(dialog.open).toBe(true);
    expect(dialog.inert).toBe(true);
    expect(attributes.has("data-closing")).toBe(true);
    expect(dialog.animate).toHaveBeenCalledOnce();
    expect(dialog.animate).toHaveBeenCalledWith([
      {clipPath:"circle(80px at 20px 30px)",opacity:"0.9"},
      {clipPath:"circle(0px at 20px 30px)",opacity:.75}
    ],{duration:650,easing:"cubic-bezier(.65,0,.58,1)",fill:"forwards"});
    resolve();await Promise.resolve();
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(dialog.inert).toBe(false);
    expect(isMenuClosing(element)).toBe(false);
  });
  it("closes immediately when reduced motion is requested or the dialog is not a page",()=>{
    for(const [reduce,page] of [[true,true],[false,false]]){
      const {dialog,element}=harness(reduce,page);
      closeMenuPage(element);
      expect(dialog.close).toHaveBeenCalledOnce();
      expect(dialog.animate).not.toHaveBeenCalled();
    }
  });
  it("finishes immediately for a route change and ignores the old completion",async()=>{
    const {dialog,element,resolve,cancel}=harness();
    closeMenuPage(element);closeMenuImmediately(element);
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
    dialog.open=true;
    resolve();await Promise.resolve();
    expect(dialog.open).toBe(true);
  });
  it("recovers if an animation never reports completion",()=>{
    vi.useFakeTimers();
    const {dialog,element}=harness();
    closeMenuPage(element);
    vi.advanceTimersByTime(750);
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(isMenuClosing(element)).toBe(false);
  });
});
