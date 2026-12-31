import {describe,it,expect,vi} from "vitest";
import type {WebGLRenderer} from "three";
import {MenuSceneHost} from "./menu-scene-host";
const mocks=vi.hoisted(()=>({created:vi.fn(),render:vi.fn(()=>true),dispose:vi.fn()}));
vi.mock("./menu-scene",()=>({MenuScene:class {constructor(){mocks.created();}render=mocks.render;dispose=mocks.dispose;}}));
const quality={motion:true,resolution:100,particles:true,flashReduction:false};
function fixture(){
  const classList={add:vi.fn(),remove:vi.fn(),toggle:vi.fn()};
  const panel={prepend:vi.fn(),classList},game={prepend:vi.fn()};
  const canvas={classList:{add:vi.fn(),remove:vi.fn()}};
  const renderer={domElement:canvas,renderLists:{dispose:vi.fn()}};
  const restore=vi.fn();
  const host=new MenuSceneHost(renderer as unknown as WebGLRenderer,panel as unknown as HTMLElement,game as unknown as HTMLElement,restore);
  return {host,panel,game,canvas,restore};
}
describe("menu renderer lifecycle",()=>{
  it("lazily attaches the shared canvas, pauses hidden and returns it to gameplay",async()=>{
    vi.clearAllMocks();const {host,panel,game,canvas,restore}=fixture();
    host.tick(0,true,false,quality);expect(mocks.created).not.toHaveBeenCalled();
    host.tick(1,true,true,quality);await vi.dynamicImportSettled();expect(mocks.created).toHaveBeenCalledOnce();
    host.tick(2,true,true,quality);expect(panel.prepend).toHaveBeenCalledWith(canvas);expect(mocks.render).toHaveBeenCalledOnce();
    host.tick(3,true,false,quality);expect(mocks.render).toHaveBeenCalledOnce();
    host.leave();expect(mocks.dispose).toHaveBeenCalledOnce();expect(game.prepend).toHaveBeenCalledWith(canvas);expect(restore).toHaveBeenCalledOnce();
  });
  it("discards a pending scene on leave, and falls back on renderer error",async()=>{
    vi.clearAllMocks();const {host,panel,restore}=fixture();
    host.tick(0,true,true,quality);host.leave();await vi.dynamicImportSettled();expect(mocks.created).not.toHaveBeenCalled();
    host.tick(1,true,true,quality);await vi.dynamicImportSettled();
    mocks.render.mockImplementationOnce(()=>{throw Error("GPU");});
    host.tick(2,true,true,quality);
    expect(panel.classList.remove).toHaveBeenCalledWith("scene-ready");expect(restore).toHaveBeenCalledOnce();
    host.tick(3,true,true,quality);expect(mocks.created).toHaveBeenCalledOnce();
  });
});
