import {bench,describe} from "vitest";
import type {WebGLRenderer} from "three";
import {MenuScene,islandBlocks} from "./menu-scene";

describe("menu scene CPU benchmark (no GPU rendering)",()=>{
  const panel={addEventListener(){},removeEventListener(){}} as unknown as HTMLElement;
  const unusedRenderer={} as WebGLRenderer;
  bench("generate deterministic island block data",()=>{islandBlocks();});
  bench("construct and dispose scene resources",()=>{const scene=new MenuScene(unusedRenderer,panel);scene.dispose();});
});
