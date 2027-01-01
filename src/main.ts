import {mountToolkit,mountToolkitEffects} from "./settings/toolkit";
import { resolveKey, bindingLabel } from "./settings/input";
import { mountMobile } from "./settings/mobile";
import type { HudAction } from "./settings/hud-layout";
import { MenuPad, menuFocusable, moveMenuFocus } from "./menu-navigation";
import { activePad, PadEdges, stick, type PadAction } from "./settings/gamepad";
import { followDistance, recommendedTier } from "./settings/camera-quality";
import { mountSettings } from "./settings/panel";
import { loadPreferences, savePreferences, type Preferences } from "./settings/preferences";
import { mountMenu } from "./menu";
import {ClickWindow} from "./menu-activities";
import { MenuSceneHost } from "./menu-scene-host";
import { MENU_CHARACTER } from "./menu-character";
import { LocalCaptureLibrary } from "./profile-captures";
import { GameCamera } from "./camera/game-camera";
import { listSavedWorlds, WORLD_KEY_PREFIX } from "./menu-data";
import {Illumination} from "./world/illumination";
import {Runtime,intersects} from "./world/runtime";
import {checkpoint,checkpointKeys,recover,decode,deletePrevious,canRestoreCheckpoint,type Archive} from "./world/archive";
import {Quality} from "./world/quality";
import {Peer} from "./world/peer";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import "./style.css";
import "./settings/settings.css";
import { BlockId, blockIdFromKey, getBlockDefinition } from "./world/registry";
import { VoxelWorld } from "./world/world";
import { BlockHistory } from "./world/history";
import { chunkOrigin, indexToLocal } from "./world/coordinates";
import { SeededTerrain, normalizeSeed, WORLD_LIMIT } from "./world/generation";
import { TerrainStream } from "./world/terrain-stream";
import { targetBlock } from "./world/targeting";
import { parseWorldSave } from "./world/save";
import { createTextureAtlas } from "./render/atlas-builder";
import { ChunkRenderManager } from "./render/chunk-renderer";
import { FixedClock } from "./physics/kinematics";
import { createPlayer, stepPlayer, PLAYER } from "./physics/player";
import { CameraMotion, cameraArmDistance, CameraInertia } from "./camera/motion";
import { FluidSimulator,liquidOf } from "./physics/fluids";
import type { HardLab } from "./physics/hard/lab";
import type { MechanicsWorld } from "./physics/mechanics";
import { MovingPlatform, RampSurface, sampleMovement, voxelAt } from "./physics/terrain";
import { FireSimulator, WEATHER, cycleWeather, type WeatherKind } from "./physics/weather";
import { SpatialSound, surfaceSound } from "./audio/spatial";

type BlockKind =
  | "grass" | "dirt" | "stone" | "cobblestone" | "bedrock"
  | "sand" | "sandstone" | "oak_log" | "oak_planks" | "leaves"
  | "bricks" | "glass" | "water" | "coal_ore" | "iron_ore"
  | "gold_ore" | "diamond_ore" | "snow" | "ice" | "wool" | "lava" | "ladder" | "conveyor" | "fire";
type BlockDefinition = { kind: BlockKind; label: string; color: number; category: string };


const blocks: BlockDefinition[] = [
  { kind: "grass", label: "Grass Block", color: 0x70a94a, category: "Nature" },
  { kind: "dirt", label: "Dirt", color: 0x875334, category: "Nature" },
  { kind: "stone", label: "Stone", color: 0x85898a, category: "Stone" },
  { kind: "cobblestone", label: "Cobblestone", color: 0x777b7b, category: "Stone" },
  { kind: "bedrock", label: "Bedrock", color: 0x393b3b, category: "Stone" },
  { kind: "sand", label: "Sand", color: 0xd8c47e, category: "Nature" },
  { kind: "sandstone", label: "Sandstone", color: 0xc9ad70, category: "Stone" },
  { kind: "oak_log", label: "Oak Log", color: 0x916039, category: "Wood" },
  { kind: "oak_planks", label: "Oak Planks", color: 0xb58a55, category: "Wood" },
  { kind: "leaves", label: "Oak Leaves", color: 0x477d45, category: "Nature" },
  { kind: "bricks", label: "Bricks", color: 0x985b4c, category: "Building" },
  { kind: "glass", label: "Glass", color: 0xb9e5e7, category: "Building" },
  { kind: "water", label: "Water", color: 0x397fc1, category: "Nature" },
  { kind: "coal_ore", label: "Coal Ore", color: 0x777b7b, category: "Ores" },
  { kind: "iron_ore", label: "Iron Ore", color: 0x9b8d80, category: "Ores" },
  { kind: "gold_ore", label: "Gold Ore", color: 0x9b8d55, category: "Ores" },
  { kind: "diamond_ore", label: "Diamond Ore", color: 0x6b9991, category: "Ores" },
  { kind: "snow", label: "Snow Block", color: 0xe8f1f2, category: "Nature" },
  { kind: "ice", label: "Ice", color: 0x9bd5e8, category: "Nature" },
  { kind: "wool", label: "White Wool", color: 0xe4e0d5, category: "Building" },
  { kind:"lava",label:"Lava Source",color:0xe85b12,category:"Nature" },
  { kind:"ladder",label:"Climbing Block",color:0x9a773e,category:"Building" },
  { kind:"conveyor",label:"Conveyor (+X)",color:0x535961,category:"Building" },
  { kind:"fire",label:"Fire",color:0xffb52d,category:"Nature" },
];
const blockByKind = new Map(blocks.map((block) => [block.kind, block]));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91c7e4);
scene.fog = new THREE.Fog(0x91c7e4, 42, 115);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 220);
camera.position.set(0, 5, 10);
camera.rotation.order="YXZ";

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.querySelector("#game")!.prepend(renderer.domElement);

// Low-resolution environment reflection for translucent materials. Generated locally.
const skyFaces=Array.from({length:6},(_,face)=>{
  const canvas=document.createElement("canvas");canvas.width=canvas.height=32;
  const context=canvas.getContext("2d")!;
  const gradient=context.createLinearGradient(0,0,0,32);
  gradient.addColorStop(0,face===3?"#65724c":"#6b9dce");gradient.addColorStop(1,face===2?"#b2dbf4":"#dce8de");
  context.fillStyle=gradient;context.fillRect(0,0,32,32);return canvas;
});
const reflectionCube=new THREE.CubeTexture(skyFaces as unknown as HTMLImageElement[]);reflectionCube.colorSpace=THREE.SRGBColorSpace;reflectionCube.needsUpdate=true;
scene.environment=reflectionCube;scene.environmentIntensity=.25;


const controls = new PointerLockControls(camera, renderer.domElement);
// The capture listener owns locked look motion so independent axes and inversion
// do not depend on private PointerLockControls methods.
document.addEventListener("mousemove",event=>{
  if(!controls.isLocked)return;
  event.stopImmediatePropagation();
  camera.rotation.y-=event.movementX*.002*preferences.sensitivity/100*preferences.horizontal/100;
  camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-event.movementY*.002*preferences.sensitivity/100*preferences.vertical/100*(preferences.invertY?-1:1),-Math.PI/2,Math.PI/2);
},true);
scene.add(new THREE.HemisphereLight(0xe5f6ff, 0x65724c, 2));
const sun = new THREE.DirectionalLight(0xfff0d5, 2.4);
sun.position.set(-24, 38, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const SEED_LAST="blockxy.last-seed";
const seedKey=(seed:string)=>WORLD_KEY_PREFIX+encodeURIComponent(seed);
const randomSeed=()=>Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(36)).join("-");
function stored(key:string):string|null{try{return localStorage.getItem(key);}catch{return null;}}
let preferences=loadPreferences({getItem:key=>stored(key)});
const initialSeed=normalizeSeed(new URLSearchParams(location.search).get("seed")??stored(SEED_LAST)??(preferences.defaultSeed||randomSeed()));
function readSeed(seed:string):SeededTerrain{
  const raw=stored(seedKey(seed));
  if(!raw)return new SeededTerrain(seed);
  const terrain=decode(JSON.parse(raw));if(terrain.seed!==seed)throw new Error("Seed mismatch");return terrain;
}
let currentTerrain:SeededTerrain,saveBlocked=false;
try{currentTerrain=readSeed(initialSeed);}catch{currentTerrain=new SeededTerrain(initialSeed);saveBlocked=true;}
const voxelWorld=new VoxelWorld(currentTerrain);
const lighting=new Illumination(voxelWorld);
voxelWorld.lightLevel=p=>lighting.level(p);
voxelWorld.roof=(x,z,y)=>currentTerrain.covered(x,z,y);
voxelWorld.onChange(({position})=>{if(position.y>=64)voxelWorld.invalidate({...position,y:0});});
let terrainStream=new TerrainStream(voxelWorld,currentTerrain);
const blockHistory=new BlockHistory(voxelWorld);
let renderDistance=preferences.renderDistance;

const quality=new Quality(),runtime=new Runtime(voxelWorld);
const online=new URLSearchParams(location.search).get("room")==="local";
let peer:Peer|undefined,mining=false;
let stamp=0;
function restoreRuntime(seed:string){
 const raw=stored(seedKey(seed));
 if(raw&&!saveBlocked){const a:Archive=JSON.parse(raw);runtime.reset(a.runtime);stamp=a.stamp??0}
}
restoreRuntime(initialSeed);
const pickupMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.24,.24,.24),new THREE.MeshLambertMaterial(),256);
pickupMesh.count=0;pickupMesh.frustumCulled=false;scene.add(pickupMesh);
const pickupTransform=new THREE.Matrix4();

let worldStarted=false;
const worldOverride=()=>worldStarted&&!online?preferences.worldPreferences.find(v=>v.seed===currentTerrain.seed):undefined;
const worldDistance=()=>worldOverride()?.distance??renderDistance;
function spawnPosition():THREE.Vector3{
  for(let r=0;r<=12;r++)for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
    if(Math.max(Math.abs(x),Math.abs(z))!==r)continue;
    const h=currentTerrain.generator.height(x,z);
    for(let y=h+8;y>=h-5;y--){
      const id=voxelWorld.getBlock({x,y,z});
      if(!id||!getBlockDefinition(id).collidable)continue;
      if(!voxelWorld.getBlock({x,y:y+1,z})&&!voxelWorld.getBlock({x,y:y+2,z}))return new THREE.Vector3(x,y+2.2,z);
      break;
    }
  }
  const x=0,z=0;let y=currentTerrain.generator.height(x,z)+1;
  for(let i=0;i<128;i++){if(voxelWorld.getBlock({x,y,z})===BlockId.Air&&voxelWorld.getBlock({x,y:y+1,z})===BlockId.Air)break;y++;}
  return new THREE.Vector3(x,y+1.2,z);
}
camera.position.copy(spawnPosition());
const textureCache = new Map<string, THREE.CanvasTexture>();

function makeTexture(kind: BlockKind, face: number): THREE.CanvasTexture {
  const cacheKey = `${kind}:${face}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  const base = blockByKind.get(kind)!.color;
  const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  const shade = (color: number, amount: number) => {
    const r = Math.max(0, Math.min(255, ((color >> 16) & 255) + amount));
    const g = Math.max(0, Math.min(255, ((color >> 8) & 255) + amount));
    const b = Math.max(0, Math.min(255, (color & 255) + amount));
    return (r << 16) | (g << 8) | b;
  };
  ctx.fillStyle = hex(base);
  ctx.fillRect(0, 0, 16, 16);
  let seed = kind.split("").reduce((a, c) => a + c.charCodeAt(0), 17) + face * 101;
  const random = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const speckles = (count: number, spread = 24) => {
    for (let i = 0; i < count; i++) {
      const v = random() > 0.5 ? spread : -spread;
      ctx.fillStyle = hex(shade(base, v));
      ctx.fillRect(Math.floor(random() * 16), Math.floor(random() * 16), 1 + Math.floor(random() * 2), 1 + Math.floor(random() * 2));
    }
  };

  if (kind === "grass" && face !== 2) {
    ctx.fillStyle = "#795033"; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#8a5b38"; ctx.fillRect(0, 4, 16, 12);
    speckles(22, 15);
    ctx.fillStyle = "#70a94a";
    for (let x = 0; x < 16; x++) ctx.fillRect(x, 0, 1, 2 + Math.floor(random() * 3));
    speckles(10, 17);
  } else if (kind === "grass") {
    speckles(42, 22);
  } else if (kind === "dirt" || kind === "sand" || kind === "snow" || kind === "wool") {
    speckles(kind === "sand" ? 35 : 28, 18);
  } else if (kind === "stone" || kind === "bedrock" || kind === "cobblestone") {
    speckles(42, 30);
    if (kind === "cobblestone") {
      ctx.strokeStyle = "#505656"; ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 7, 7); ctx.strokeRect(8.5, 0.5, 7, 7);
      ctx.strokeRect(4.5, 8.5, 7, 7); ctx.strokeRect(-3.5, 8.5, 7, 7);
    }
    if (kind === "bedrock") { ctx.fillStyle = "#242626"; for (let i = 0; i < 20; i++) ctx.fillRect(Math.floor(random()*16),Math.floor(random()*16),2,1); }
  } else if (kind === "oak_log") {
    if (face === 2 || face === 3) {
      ctx.fillStyle = "#c39a62"; ctx.fillRect(0,0,16,16);
      ctx.strokeStyle = "#80512f"; ctx.lineWidth = 1;
      ctx.strokeRect(2,2,12,12); ctx.strokeRect(5,5,6,6);
      ctx.fillStyle = "#e0bb7d"; ctx.fillRect(7,7,2,2);
    } else {
      ctx.fillStyle = "#80512f"; ctx.fillRect(0,0,16,16);
      for (let x=2; x<16; x+=4) { ctx.fillStyle = x%2 ? "#a87543" : "#694329"; ctx.fillRect(x,0,2,16); }
      speckles(10,12);
    }
  } else if (kind === "oak_planks") {
    ctx.strokeStyle = "#795536"; ctx.lineWidth = 1;
    [0,5,10,15].forEach(y => { ctx.beginPath();ctx.moveTo(0,y+.5);ctx.lineTo(16,y+.5);ctx.stroke(); });
    speckles(12,13);
  } else if (kind === "leaves") {
    speckles(65, 28);
    ctx.fillStyle = "#294f2c";
    for (let i=0;i<18;i++) if(random()>.45) ctx.fillRect(Math.floor(random()*16),Math.floor(random()*16),1,1);
  } else if (kind === "bricks") {
    ctx.fillStyle = "#d0b49b"; ctx.fillRect(0,0,16,16);
    ctx.fillStyle = "#985b4c";
    for(let y=1;y<16;y+=5){ctx.fillRect(0,y,16,4);ctx.clearRect(y%2?0:4,y,1,4);for(let x=(y%2?0:4);x<16;x+=8)ctx.clearRect(x,y,1,4);}
    ctx.fillStyle="#985b4c";for(let y=0;y<16;y+=5)ctx.fillRect(0,y,16,1);
  } else if (kind === "glass" || kind === "ice") {
    ctx.fillStyle = kind === "glass" ? "#a9dce2" : "#9bd5e8";
    ctx.fillRect(0,0,16,16); ctx.fillStyle = "#e8ffff";
    ctx.fillRect(1,1,2,14);ctx.fillRect(1,1,14,2);
    ctx.fillStyle = "#77b7d0";ctx.fillRect(13,3,2,12);ctx.fillRect(3,13,12,2);
  } else if (kind === "water") {
    ctx.fillStyle="#397fc1";ctx.fillRect(0,0,16,16);ctx.fillStyle="#68b5e0";
    for(let y=2;y<16;y+=5)for(let x=(y%2?1:4);x<16;x+=7)ctx.fillRect(x,y,3,1);
  } else if(kind==="lava"||kind==="fire"){
    speckles(50,38);ctx.fillStyle="#ffd15a";
    for(let i=0;i<15;i++)ctx.fillRect(Math.floor(random()*16),Math.floor(random()*16),2,3);
  } else if(kind==="ladder"){
    ctx.clearRect(0,0,16,16);ctx.fillStyle="#936731";ctx.fillRect(2,0,2,16);ctx.fillRect(12,0,2,16);
    for(let y=1;y<16;y+=5)ctx.fillRect(3,y,10,2);
  } else if(kind==="conveyor"){
    ctx.fillStyle="#242a32";ctx.fillRect(0,0,16,16);ctx.fillStyle="#dab049";
    for(let x=2;x<16;x+=5){ctx.fillRect(x,3,2,10);}
  } else if (kind.endsWith("_ore")) {
    speckles(28,20);
    const ore = kind === "coal_ore" ? "#292d2e" : kind === "iron_ore" ? "#d4b49b" : kind === "gold_ore" ? "#f3cb38" : "#4de5df";
    for(let i=0;i<13;i++){ctx.fillStyle=ore;const x=Math.floor(random()*14),y=Math.floor(random()*14);ctx.fillRect(x,y,2,2);}
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

const atlasTiles = blocks.flatMap((block) =>
  Array.from({ length: 6 }, (_, face) => ({
    key: `${block.kind}_${face}`,
    source: makeTexture(block.kind, face).image as HTMLCanvasElement,
  })),
);
const textureAtlas = createTextureAtlas(atlasTiles);
const atlasCanvas=textureAtlas.texture.image as HTMLCanvasElement;
const atlasContext=atlasCanvas.getContext("2d")!;
const originalAtlas=atlasContext.getImageData(0,0,atlasCanvas.width,atlasCanvas.height);
let appliedTexturePack="classic",appliedAtlas="",textureRequest=0;
function applyTexturePack(pack:string,custom:string){
  if(appliedTexturePack===pack&&appliedAtlas===custom)return;
  const request=++textureRequest;appliedTexturePack=pack;appliedAtlas=custom;
  const image=new ImageData(new Uint8ClampedArray(originalAtlas.data),originalAtlas.width,originalAtlas.height);
  for(let i=0;i<image.data.length;i+=4)for(let c=0;c<3;c++){
    const v=image.data[i+c];image.data[i+c]=pack==="pastel"?v*.72+255*.28:pack==="crisp"?(v-128)*1.32+128:v;
  }
  atlasContext.putImageData(image,0,0);textureAtlas.texture.needsUpdate=true;
  if(pack==="custom"&&custom){const img=new Image();img.onload=()=>{if(request!==textureRequest||img.naturalWidth!==atlasCanvas.width||img.naturalHeight!==atlasCanvas.height)return;atlasContext.clearRect(0,0,atlasCanvas.width,atlasCanvas.height);atlasContext.drawImage(img,0,0);textureAtlas.texture.needsUpdate=true;};img.src=custom;}
}
function downloadAtlasTemplate(){const c=document.createElement("canvas");c.width=originalAtlas.width;c.height=originalAtlas.height;c.getContext("2d")!.putImageData(originalAtlas,0,0);return c.toDataURL("image/png");}
const chunkRenderer = new ChunkRenderManager(scene, voxelWorld, textureAtlas.texture, textureAtlas.layout);

function addBlock(x:number,y:number,z:number,kind:BlockKind):void{
  const position={x,y,z};if([x,y,z].some(n=>Math.abs(n)>WORLD_LIMIT)||voxelWorld.getBlock(position)!==BlockId.Air)return;
  const id=blockIdFromKey(kind);
  if(intersects(position,playerState))return;
  if(id===BlockId.Ladder&& ![[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>solidAt(x+a,y,z+b))){showToast("Needs wall support");return;}
  if(!creativeMode&&!runtime.take(id)){showToast("Collect this material first");return;}
  if(creativeMode)blockHistory.edit(position,id);else voxelWorld.setBlock(position,id);
  runtime.rotate(position,((Math.round(camera.rotation.y/(Math.PI/2))%4)+4)%4);
  audio.play(surfaceSound(id),position,undefined,"placement");chunkRenderer.rebuildDirty();
}
function removeBlock(position:{x:number;y:number;z:number}):void{
  if(voxelWorld.getBlock(position)===BlockId.Air)return;
  audio.play(surfaceSound(voxelWorld.getBlock(position)),position,undefined,"breaking");blockHistory.edit(position,BlockId.Air);chunkRenderer.rebuildDirty();
}
terrainStream.update(camera.position,Math.min(worldDistance(),preferences.lowMemory?2:12),preferences.lowMemory?1:6);
chunkRenderer.updateAroundPlayer(camera.position,Math.min(worldDistance(),preferences.lowMemory?2:12));
const outlineBox=new THREE.BoxGeometry(1.006,1.006,1.006);
const outlineGeometry=new THREE.EdgesGeometry(outlineBox);outlineBox.dispose();
const outline=new THREE.LineSegments(outlineGeometry,new THREE.LineBasicMaterial({color:0x161b22,transparent:true,opacity:.95,depthWrite:false}));
outline.visible=false;outline.renderOrder=2;scene.add(outline);
const aimDirection=new THREE.Vector3();
function aimTarget(){
  camera.getWorldDirection(aimDirection);
  return targetBlock(camera.position,aimDirection,p=>voxelWorld.getBlock(p)!==BlockId.Air,8);
}
const hotbarIndices=[0,1,2,3,4,5,6,7,8];
let selectedSlot=0;
let selected=hotbarIndices[selectedSlot];
let creativeMode=online||preferences.defaultMode==="creative";
let inventoryOpen=false;
let toastTimer=0;
const toast=document.querySelector<HTMLElement>("#toast")!;
const perfOverlay=document.querySelector<HTMLElement>("#perf-overlay")!;
let perfFrames=0;
let perfElapsed=0;
function updatePerformance(delta:number):void{
  if(perfOverlay.classList.contains("hidden"))return;
  if(preferences.frameGraph){frameHistory.push(delta*1000);if(frameHistory.length>40)frameHistory.shift();}
  perfFrames+=1;
  perfElapsed+=delta;
  if(perfElapsed<0.5)return;
  const fps=Math.round(perfFrames/perfElapsed);
  let blockCount=0;
  for(const [,chunk] of voxelWorld.entries()){
    for(const id of chunk.blocks)if(id!==BlockId.Air)blockCount+=1;
  }
  perfOverlay.textContent=[
    `P95       ${quality.p95.toFixed(1)} ms · ${Math.round(quality.scale*100)}%`,
    `MESH      ${(chunkRenderer.bytes/1048576).toFixed(1)} MiB · ${terrainStream.backlog} waiting`,
    `REGION    ${currentTerrain.generator.biome(Math.round(camera.position.x),Math.round(camera.position.z))}`,
    `FPS       ${fps}`,
    `BLOCKS    ${blockCount.toLocaleString()}`,
    `CHUNKS    ${chunkRenderer.renderedChunkCount} rendered / ${voxelWorld.loadedChunkCount} stored`,
    `DISTANCE  ${worldDistance()} chunks`,
    `SEED      ${currentTerrain.seed}`,
    `EDITS     ${currentTerrain.editCount}`,
    ...(peer?[peer.diagnostics]:[]),
    ...(preferences.frameGraph?["FRAME MS  "+frameHistory.map(ms=>"▁▂▃▄▅▆▇█"[Math.min(7,Math.floor(ms/8))]).join("")]:[]),
    ...(preferences.physicsDebug?[`PHYSICS   ticks ${physicsTicks} · bodies ${rigidVisuals.size} · grounded ${playerState.grounded}`,`VELOCITY  ${Object.values(playerState.velocity).map(v=>v.toFixed(2)).join(" / ")}`]:[]),
    ...(preferences.lightingDebug?[( ()=>{const hit=aimTarget();return hit?`LIGHT     ${lighting.level(hit.position)} · roof ${currentTerrain.covered(hit.position.x,hit.position.z,hit.position.y)}`:"LIGHT     no target";})()]:[]),
    ...(hardLab?[hardLab.status]:[]),
  ].join("\n");
  perfFrames=0;
  perfElapsed=0;
}
function showToast(message:string):void{
  toast.textContent=message;toast.style.opacity="1";
  window.clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>toast.style.opacity="0",1400);
}

const hotbar=document.querySelector<HTMLElement>("#hotbar")!;
const inventory=document.querySelector<HTMLElement>("#inventory")!;
const inventoryGrid=document.querySelector<HTMLElement>("#inventory-grid")!;
const inventoryFilters=document.querySelector<HTMLElement>("#inventory-filters")!;
let activeCategory="All";
const selectedName=document.querySelector<HTMLElement>("#selected-name")!;
const modeLabel=document.querySelector<HTMLElement>("#mode-label")!;
const healthLabel=document.querySelector<HTMLElement>("#health-label")!;
const slotElements:HTMLElement[]=[];
function selectBlock(index:number):void{
  selected=(index+blocks.length)%blocks.length;
  hotbarIndices[selectedSlot]=selected;
  updateSelectedDisplay();
  document.querySelectorAll<HTMLElement>(".inventory-item").forEach(item=>item.classList.toggle("chosen",item.dataset.kind===blocks[selected].kind));
}
function chooseHotbarSlot(slot:number):void{
  selectedSlot=(slot+9)%9;
  selected=hotbarIndices[selectedSlot];
  updateSelectedDisplay();
}
for(let i=0;i<9;i++){
  const slot=document.createElement("div");
  slot.className="slot";
  slot.innerHTML=`<small>${i+1}</small><div class="slot-texture"></div>`;
  slot.title=blocks[i].label;
  slotElements.push(slot);hotbar.append(slot);
}
function buildInventory():void{
  inventoryFilters.innerHTML="";
  const categories=["All",...new Set(blocks.map(block=>block.category))];
  categories.forEach(category=>{
    const filter=document.createElement("button");
    filter.className="inventory-filter"+(activeCategory===category?" selected":"");
    filter.textContent=category;
    filter.addEventListener("click",()=>{activeCategory=category;buildInventory();});
    inventoryFilters.append(filter);
  });
  inventoryGrid.innerHTML="";
  blocks.forEach((block,index)=>{
    if(activeCategory!=="All"&&block.category!==activeCategory)return;
    const item=document.createElement("button");
    item.className="inventory-item";
    item.dataset.kind=block.kind;
    item.innerHTML=`<span class="inventory-swatch"></span><span>${block.label}</span>`;
    const preview=makeTexture(block.kind,2).image as HTMLCanvasElement;
    item.querySelector<HTMLElement>(".inventory-swatch")!.style.backgroundImage="url("+preview.toDataURL()+")";
    item.addEventListener("click",()=>{selectBlock(index);closeInventory();});
    inventoryGrid.append(item);
  });
}
function syncHotbarTextures():void{
  slotElements.forEach((slot,i)=>{
    const block=blocks[hotbarIndices[i]];
    const swatch=slot.querySelector<HTMLElement>(".slot-texture")!;
    const preview=makeTexture(block.kind,2).image as HTMLCanvasElement;
    swatch.style.backgroundImage="url("+preview.toDataURL()+")";
    slot.title=block.label;
  });
}
function openInventory():void{
  inventoryOpen=true;inventory.classList.remove("hidden");
  leavePlay();buildInventory();selectBlock(selected);
}
function closeInventory():void{
  inventoryOpen=false;inventory.classList.add("hidden");
  if(welcome.classList.contains("hidden")&&pause.classList.contains("hidden"))enterPlay();
}
updateSelectedDisplay();

const welcome=document.querySelector<HTMLElement>("#welcome")!;
const pause=document.querySelector<HTMLElement>("#pause")!;
const hud=document.querySelector<HTMLElement>("#hud")!;
const crosshair=document.querySelector<HTMLElement>("#crosshair")!;
const seedInput=document.querySelector<HTMLInputElement>("#world-seed")!;
seedInput.value=currentTerrain.seed;
document.querySelector("#random-seed")!.addEventListener("click",()=>{seedInput.value=randomSeed();});
document.querySelector("#play-button")!.addEventListener("click",()=>{
  if(!menu.canLaunch())return;
  if(online){
    worldStarted=true;peer??=new Peer(scene,playerState,voxelWorld,activateTerrain,showToast);menu.closeWorldSetup();enterPlay();return;
  }
  const seed=normalizeSeed(seedInput.value);
  if(seed!==currentTerrain.seed){
    try{activateTerrain(readSeed(seed));saveBlocked=false;restoreRuntime(seed);}catch{menu.worldSetupError("Invalid saved seed. Choose another seed.");return;}
  }
  seedInput.value=currentTerrain.seed;worldStarted=true;creativeMode=(worldOverride()?.mode??preferences.defaultMode)==="creative";updateMode();
  if(saveBlocked)showToast("Save invalid; write disabled to protect original");
  try{localStorage.setItem(SEED_LAST,currentTerrain.seed);}catch{/* Storage unavailable. */}
  const url=new URL(location.href);url.searchParams.set("seed",currentTerrain.seed);history.replaceState(null,"",url);
  menu.closeWorldSetup();
  enterPlay();
  const recoveryState=()=>({terrain:currentTerrain,worldRevision:voxelWorld.editRevision,runtimeRevision:runtime.editRevision,stamp});
  const before=recoveryState();
  if(!saveBlocked)void recover(seed).then(a=>{
    if(a&&!saveBlocked&&canRestoreCheckpoint(before,recoveryState(),a)&&(!currentTerrain.editCount||stamp>0)){
      activateTerrain(decode(a));runtime.reset(a.runtime);stamp=a.stamp??0;showToast("Checkpoint restored");
    }
  }).catch(()=>{});
});
document.querySelector("#resume-button")!.addEventListener("click",()=>enterPlay());
document.querySelector("#return-menu-button")!.addEventListener("click",()=>{
  if(gameCamera.busy){gameCamera.stop();showToast("Wait for the camera to finish saving.");return;}
  if(!online){
    try{persistWorld();}catch{showToast("Local backup full · export your world first");return;}
  }
  const url=new URL(location.href);
  url.searchParams.delete("room");
  location.assign(url);
});
document.querySelector("#inventory-close")!.addEventListener("click",closeInventory);
controls.addEventListener("lock",()=>{
  toolkitEffects.refresh();
  void audio.enable().catch(()=>{});
  menu.enteredWorld(online?undefined:currentTerrain.seed);
  welcome.classList.add("hidden");pause.classList.add("hidden");
  hud.classList.remove("hidden");crosshair.style.display="block";
});
controls.addEventListener("unlock",()=>{toolkitEffects.refresh();gameCamera.stop();mining=false;runtime.cancel();tapMineTarget=undefined;keys.clear();padKeys.clear();sprintLatched=false;crouchLatched=false;mobileInput?.reset();
  if(inventoryOpen)return;
  if(welcome.classList.contains("hidden"))pause.classList.remove("hidden");
  crosshair.style.display="none";
});

const keys=new Set<string>(),padKeys=new Set<string>();
const keyDown=(code:string)=>keys.has(code)||padKeys.has(code);
const padEdges=new PadEdges();
let currentPad:Gamepad|undefined,controllerPlaying=false,controllerDispatch=false,controllerMenuDispatch=false;
const menuPad=new MenuPad();
let padReady=false;
let sprintLatched=false,crouchLatched=false;
const sprintActive=()=> (preferences.sprintToggle?sprintLatched:keyDown("ControlLeft")||keyDown("ControlRight"))||(preferences.autoSprint&&!!mobileInput&&Math.hypot(mobileInput.vector().x,mobileInput.vector().y)>=preferences.joystickSprint/100);
const crouchActive=()=>preferences.crouchToggle?crouchLatched:keyDown("ShiftLeft")||keyDown("ShiftRight");
const touch=matchMedia("(pointer: coarse)").matches;
let touchPlaying=false;
function playing(){return controllerPlaying||(touch?touchPlaying:controls.isLocked);}
function enterPlay(){
  profileScene?.leave();
  menuScene.leave();
  if(controllerMenuDispatch){controllerPlaying=true;padReady=false;controls.dispatchEvent({type:"lock"});return;}
  if(!touch){controls.lock();return;}
  touchPlaying=true;controls.dispatchEvent({type:"lock"});
}
function leavePlay(){
  if(controllerPlaying){controllerPlaying=false;controls.dispatchEvent({type:"unlock"});return;}
  if(!touch){controls.unlock();return;}
  touchPlaying=false;controls.dispatchEvent({type:"unlock"});
}
let mobileInput:ReturnType<typeof mountMobile>|undefined;
let mobileDispatch=false;
let tapMineTarget:string|undefined;
const mobileCodes:Partial<Record<HudAction,string>>={jump:"Space",down:"ShiftLeft",sprint:"ControlLeft",inventory:"KeyE",rotate:"KeyF",camera:"KeyV",slide:"KeyQ",mode:"KeyG"};
function mobileAction(id:HudAction,pressed:boolean,fromPad=false){
  if(pressed&&id==="pause"){leavePlay();return;}
  if(pressed&&(id==="previous"||id==="next")){chooseHotbarSlot(selectedSlot+(id==="next"?1:-1));return;}
  if(id==="mine"||id==="place"){
    if(id==="mine"&&!fromPad&&preferences.tapBreak&&!creativeMode&&!online){
      if(pressed){if(mining){mining=false;tapMineTarget=undefined;runtime.cancel();}else{const hit=aimTarget();if(hit){mining=true;tapMineTarget=JSON.stringify(hit.position);}}}return;
    }
    mobileDispatch=true;
    try{window.dispatchEvent(new MouseEvent(pressed?"mousedown":"mouseup",{button:id==="mine"?0:2}));}finally{mobileDispatch=false;}
    return;
  }
  const code=mobileCodes[id];if(!code)return;
  mobileDispatch=true;
  try{window.dispatchEvent(new KeyboardEvent(pressed?"keydown":"keyup",{code}));}finally{mobileDispatch=false;}
}
function dispatchPad(action:PadAction,on:boolean){
  controllerDispatch=true;
  try{mobileAction(action==="break"?"mine":action, on,true);}finally{controllerDispatch=false;}
}
function pollController(){
  const pad=activePad();
  if(currentPad&&(!pad||pad.index!==currentPad.index)){
    document.body.classList.remove("controller-navigation");
    padEdges.clear(dispatchPad);padKeys.clear();menuPad.reset();padReady=false;
    if(controllerPlaying)leavePlay();
  }
  currentPad=pad;
  if(playing()&&!inventoryOpen){
    if(!padReady&&!pad?.buttons.some(b=>b.pressed||b.value>=preferences.padThreshold/100))padReady=true;
    if(padReady)padEdges.update(pad,preferences.padBindings,preferences.padThreshold/100,dispatchPad);
    menuPad.reset();
    return;
  }
  padReady=false;padEdges.clear(dispatchPad);padKeys.clear();
  const command=menuPad.sample(pad,{confirmButton:preferences.padBindings.jump,backButton:preferences.padBindings.down,threshold:preferences.padThreshold/100,deadzone:preferences.padDeadzone/100},performance.now(),preferences.padMenu&&!document.hidden&&document.hasFocus());
  if(!command.move&&!command.confirm&&!command.back)return;
  document.body.classList.add("controller-navigation");
  const root=Array.from(document.querySelectorAll<HTMLElement>("dialog[open]")).at(-1)??(inventoryOpen?inventory:!welcome.classList.contains("hidden")?welcome:pause);
  if(command.move)moveMenuFocus(root,command.move);
  if(command.confirm||command.back){
    controllerMenuDispatch=true;
    try{
      if(command.confirm){const items=menuFocusable(root);(items.includes(document.activeElement as HTMLElement)?document.activeElement as HTMLElement:items[0])?.click();}
      else if(root instanceof HTMLDialogElement){if(root.dispatchEvent(new Event("cancel",{cancelable:true})))root.close();}
      else if(inventoryOpen)closeInventory();else if(root===pause)enterPlay();
    }finally{controllerMenuDispatch=false;}
  }
}
if(touch){
  mobileInput=mountMobile(hud,()=>preferences,mobileAction);
  slotElements.forEach((slot,i)=>slot.addEventListener("pointerdown",event=>{event.preventDefault();if(playing())chooseHotbarSlot(i);}));
  const canvas=renderer.domElement;canvas.style.touchAction="none";
  let drag:{id:number;x:number;y:number}|undefined;
  canvas.onpointerdown=e=>{if(playing()&&!drag){canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};}};
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||!playing())return;
    camera.rotation.y-=(e.clientX-drag.x)*.005*preferences.touchSensitivity/80*preferences.touchHorizontal/100;
    camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-(e.clientY-drag.y)*.005*preferences.touchSensitivity/80*preferences.touchVertical/100*(preferences.invertY?-1:1),-1.55,1.55);
    drag.x=e.clientX;drag.y=e.clientY;
  };
  canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=undefined;};
}

const simulationClock=new FixedClock();
const playerState=createPlayer(camera.position);
const cameraMotion=new CameraMotion();
const renderCamera=camera.clone();
let jumpPressed=false, thirdPerson=preferences.cameraView==="third", reducedMotion=false;
let landingEffect=0;
let weather:WeatherKind="clear";
const fluids=new FluidSimulator(voxelWorld), fire=new FireSimulator(voxelWorld);

const audio=new SpatialSound();
const soundCue=document.createElement("div");soundCue.id="sound-cues";soundCue.hidden=true;soundCue.setAttribute("role","status");hud.append(soundCue);
let cueTime=0,cueTimer=0;
audio.onCue=(kind,point,category)=>{
  const relative=new THREE.Vector3(point.x,point.y,point.z).sub(camera.position);
  if(relative.length()>24)return;
  if(preferences.padVibration&&(category==="breaking"||category==="placement"))void currentPad?.vibrationActuator?.playEffect("dual-rumble",{duration:80,strongMagnitude:.23,weakMagnitude:.15}).catch(()=>{});
  if(!preferences.visualSound||performance.now()-cueTime<250)return;
  cueTime=performance.now();
  const near=relative.length()<2;relative.applyQuaternion(camera.quaternion.clone().invert());
  const direction=near?"nearby":Math.abs(relative.x)>Math.abs(relative.z)?relative.x>0?"right":"left":relative.z>0?"behind":"ahead";
  soundCue.textContent=(category??kind)+" · "+direction;soundCue.hidden=false;
  clearTimeout(cueTimer);cueTimer=window.setTimeout(()=>{soundCue.hidden=true;},1500);
};
const cameraInertia=new CameraInertia();
const previousEye=camera.position.clone();
let physicsTicks=0, footstepTime=0;
let mechanics:MechanicsWorld|undefined;
const rigidVisuals=new Map<import("./physics/mechanics").RigidEntity,THREE.Mesh>();
const platforms:{simulation:MovingPlatform;mesh:THREE.Mesh}[]=[];
const ramps:{simulation:RampSurface;mesh:THREE.Mesh}[]=[];
let physicsLoading=false;
let physicsGeneration=0;
let hardLab:HardLab|undefined,hardMode=-1,hardLoading=false;
async function cycleHardLab():Promise<void>{
  if(hardLoading)return;
  hardLoading=true;const generation=physicsGeneration;
  try{
    const {HardLab,LAB_NAMES}=await import("./physics/hard/lab");
    if(generation!==physicsGeneration)return;
    hardLab?.dispose();hardLab=undefined;hardMode=(hardMode+1)%LAB_NAMES.length;
    const forward=camera.getWorldDirection(new THREE.Vector3());forward.y=0;
    if(forward.lengthSq()<.001)forward.set(0,0,-1);forward.normalize();
    const origin=camera.position.clone().addScaledVector(forward,5.5);
    origin.y=camera.position.y-1.4;
    hardLab=new HardLab(scene,hardMode,origin,(p,velocity)=>audio.play("metal",p,velocity));
    showToast("Physics lab · "+hardLab.name+" · I to interact");
  }catch(error){console.error(error);showToast("Physics lab initialization failed");}
  finally{hardLoading=false;}
}
const effectsGroup=new THREE.Group();scene.add(effectsGroup);
const flameLight=new THREE.PointLight(0xffad44,0,8,2);scene.add(flameLight);
const smokePositions=new Float32Array(32*3);
const smokeGeo=new THREE.BufferGeometry();smokeGeo.setAttribute("position",new THREE.BufferAttribute(smokePositions,3));
const smoke=new THREE.Points(smokeGeo,new THREE.PointsMaterial({color:0x59616b,size:.25,transparent:true,opacity:.35,depthWrite:false}));scene.add(smoke);
const splashPositions=new Float32Array(24*3);
const splashGeo=new THREE.BufferGeometry();splashGeo.setAttribute("position",new THREE.BufferAttribute(splashPositions,3));
const splash=new THREE.Points(splashGeo,new THREE.PointsMaterial({color:0x8ecbf3,size:.07,transparent:true,opacity:.8,depthWrite:false}));scene.add(splash);
let splashAge=10;
const splashCenter=new THREE.Vector3();
const splashMotion=Array.from({length:24},(_,i)=>({x:Math.cos(i*2.399)*1.7,y:1.7+(i%5)*.3,z:Math.sin(i*2.399)*1.7}));
const lookDirection=new THREE.Vector3();
async function spawnRigid(kind:"box"|"ball"|"spring"|"lever"):Promise<void>{
  if(physicsLoading)return;
  if((mechanics?.bodies.length??0)>=12){showToast("Physics object limit reached");return;}
  physicsLoading=true;
  const generation=physicsGeneration;
  try{
    const module=await import("./physics/mechanics");await module.initMechanics();if(generation!==physicsGeneration)return;mechanics??=new module.MechanicsWorld();
    const p=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3));p.y+=1;
    const entity=kind==="lever"?mechanics.lever({x:p.x,y:p.y+.4,z:p.z},p,{x:0,y:0,z:1}):mechanics.spawn(p,kind==="ball"?"ball":"box");
    if(kind==="spring")mechanics.spring(mechanics.anchor({...p,y:p.y+2}),entity.body,1.25,40,3);
    if(kind==="lever")entity.body.applyTorqueImpulse({x:0,y:0,z:2},true);
    const geometry=entity.kind==="ball"?new THREE.SphereGeometry(entity.size/2,16,12):new THREE.BoxGeometry(entity.size,entity.size,entity.size);
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:kind==="ball"?0x7faa64:0xd5a25d,roughness:.5}));
    mesh.castShadow=true;mesh.receiveShadow=true;effectsGroup.add(mesh);rigidVisuals.set(entity,mesh);
  }catch(error){console.error(error);showToast("Rigid-body initialization failed");}
  finally{physicsLoading=false;}
}
function clearPhysicsObjects():void{
  physicsGeneration++;
  hardLab?.dispose();hardLab=undefined;hardMode=-1;
  mechanics?.dispose();mechanics=undefined;
  for(const mesh of rigidVisuals.values()){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();effectsGroup.remove(mesh);}
  rigidVisuals.clear();
  for(const {mesh} of platforms){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();effectsGroup.remove(mesh);}
  platforms.length=0;
  for(const {mesh} of ramps){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();effectsGroup.remove(mesh);}
  ramps.length=0;
}
const solidAt=(x:number,y:number,z:number):boolean=>{
  const id=voxelWorld.getBlock({x,y,z});
  return id!==BlockId.Air && getBlockDefinition(id).collidable;
};
const avatar=new THREE.Group();
const avatarBody=new THREE.Mesh(new THREE.BoxGeometry(.55,.95,.32),new THREE.MeshLambertMaterial({color:0x417bc0}));
avatarBody.position.y=.94;
const avatarLimbs=new THREE.InstancedMesh(new THREE.BoxGeometry(.18,.48,.22),new THREE.MeshLambertMaterial({color:0x354d78}),4);
const limbMatrix=new THREE.Matrix4();
for(const [i,pos] of [[0,[-.15,.24,0]],[1,[.15,.24,0]],[2,[-.39,.94,0]],[3,[.39,.94,0]]] as const){
  limbMatrix.makeTranslation(pos[0],pos[1],pos[2]);avatarLimbs.setMatrixAt(i,limbMatrix);
}
avatarLimbs.instanceMatrix.needsUpdate=true;
const avatarHead=new THREE.Mesh(new THREE.BoxGeometry(.44,.44,.44),new THREE.MeshLambertMaterial({color:0xdcb28e}));
avatarHead.position.y=1.59;
avatar.add(avatarBody,avatarHead,avatarLimbs);
scene.add(avatar);
const particleCount=600;
const particlePositions=new Float32Array(particleCount*3);
for(let i=0;i<particleCount;i++){
  particlePositions[i*3]=(Math.random()-.5)*30;
  particlePositions[i*3+1]=Math.random()*18;
  particlePositions[i*3+2]=(Math.random()-.5)*30;
}
const weatherGeometry=new THREE.BufferGeometry();
weatherGeometry.setAttribute("position",new THREE.BufferAttribute(particlePositions,3));
const weatherParticles=new THREE.Points(weatherGeometry,new THREE.PointsMaterial({color:0xffffff,size:.055,transparent:true,opacity:.75,depthWrite:false}));
scene.add(weatherParticles);
function updateMode():void{
  modeLabel.textContent=creativeMode?"CREATIVE":"SURVIVAL";
  modeLabel.classList.toggle("creative",creativeMode);
}
function updateSelectedDisplay():void{
  syncHotbarTextures();
  selectedName.textContent=blocks[selected].label;
  slotElements.forEach((slot,i)=>slot.classList.toggle("active",i===selectedSlot));
}
window.addEventListener("keydown",event=>{
  if(!welcome.classList.contains("hidden")||settingsPanel.isOpen())return;
  if(event.target instanceof HTMLElement&&(event.target.matches("input,textarea,select")||event.target.isContentEditable)||toolkit.isOpen())return;
  if(playing()&&!event.repeat&&event.altKey&&event.shiftKey&&["KeyS","KeyR"].includes(event.code)){
    event.preventDefault();
    if(event.code==="KeyS")gameCamera.screenshot();
    else if(gameCamera.recordingActive)gameCamera.stop();else gameCamera.start();
    return;
  }
  const code=mobileDispatch?event.code:resolveKey(preferences.bindings,event.code,event.ctrlKey);
  if(!code&&!event.altKey)return;
  if(code==="Save"){event.preventDefault();if(!online&&!event.repeat)saveWorld();return;}
  if(code==="Load"){event.preventDefault();if(!online&&!event.repeat)loadWorld();return;}
  if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.code)||code=== "F3")event.preventDefault();
  if(online&&["KeyG","KeyB","KeyH","KeyP","KeyJ","KeyZ","KeyY","KeyL","KeyF"].includes(code))return;
  if(event.altKey&&event.code==="KeyE"&&!online){event.preventDefault();exportWorld();return;}
  if(event.altKey&&event.code==="KeyI"&&!online){event.preventDefault();importWorld();return;}
  if(code==="KeyF"&&!event.repeat&&playing()){const hit=aimTarget();if(hit&&runtime.rotate(hit.position))showToast("Conveyor rotated");}
  if(!code)return;
  (controllerDispatch?padKeys:keys).add(code);
  if(playing()&&!event.repeat){
    if(preferences.sprintToggle&&(code==="ControlLeft"||code==="ControlRight"))sprintLatched=!sprintLatched;
    if(!creativeMode&&preferences.crouchToggle&&(code==="ShiftLeft"||code==="ShiftRight"))crouchLatched=!crouchLatched;
  }
  if(code==="Space"&&!event.repeat&&playing())jumpPressed=true;
  if(code==="KeyV"&&!event.repeat&&playing()){thirdPerson=!thirdPerson;preferences.cameraView=thirdPerson?"third":"first";savePreferences(localStorage,preferences);showToast(thirdPerson?"Third-person camera":"First-person camera");}
  if(code==="KeyM"&&!event.repeat&&playing()){preferences.reducedMotion=!preferences.reducedMotion;applyPreferences(preferences);savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},preferences);showToast(reducedMotion?"Camera motion reduced":"Camera motion enabled");}
  if(code==="KeyH"&&!event.repeat&&playing())void cycleHardLab();
  if(code==="KeyI"&&!event.altKey&&!event.repeat&&playing()&&hardLab){hardLab.action();showToast(hardLab.status);}
  if(code==="KeyT"&&!event.repeat&&playing()){weather=cycleWeather(weather);showToast("Weather · "+weather);}
  if(code==="KeyB"&&!event.repeat&&playing())void spawnRigid(event.shiftKey?"ball":event.altKey?"spring":event.ctrlKey?"lever":"box");
  if(code==="KeyP"&&!event.repeat&&playing()&&event.shiftKey&&ramps.length<4){
    const p=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3));
    const simulation=new RampSurface({x:p.x,y:camera.position.y-playerState.eyeHeight,z:p.z});
    const data=simulation.geometry(),geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(data.positions,3));geometry.setIndex(new THREE.BufferAttribute(data.indices,1));
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xb99d75,roughness:.9,flatShading:true}));
    mesh.castShadow=true;mesh.receiveShadow=true;effectsGroup.add(mesh);ramps.push({simulation,mesh});
  }else if(code==="KeyP"&&!event.repeat&&playing()&&!event.shiftKey&&platforms.length<4){
    const p=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3));
    const simulation=new MovingPlatform({x:p.x,y:p.y-1,z:p.z});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(3,.3,3),new THREE.MeshStandardMaterial({color:0x748ea5}));
    mesh.position.copy(simulation.position);mesh.castShadow=true;effectsGroup.add(mesh);platforms.push({simulation,mesh});
  }
  if(code==="KeyX"&&!event.repeat&&playing()&&!physicsLoading)clearPhysicsObjects();
  if(code==="KeyE"&&!event.repeat){if(inventoryOpen)closeInventory();else if(playing())openInventory();}
  if(code==="Escape"&&inventoryOpen){closeInventory();event.stopPropagation();}
  else if(code==="Escape"&&controllerPlaying){leavePlay();event.stopPropagation();}
  if(code==="KeyG"&&!event.repeat){creativeMode=!creativeMode;sprintLatched=false;crouchLatched=false;blockHistory.clear();runtime.cancel();mining=false;tapMineTarget=undefined;playerState.velocity.y=0;updateMode();showToast(creativeMode?"Creative mode enabled":"Survival mode enabled");}
  if(code==="F3"&&!event.repeat){event.preventDefault();perfOverlay.classList.toggle("hidden");preferences.diagnostics=!perfOverlay.classList.contains("hidden");savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},preferences);perfFrames=0;perfElapsed=0;}
  if(code==="BracketLeft"&&!event.repeat){const distance=Math.max(1,worldDistance()-1);const override=worldOverride();if(override)override.distance=distance;else preferences.renderDistance=renderDistance=distance;savePreferences(localStorage,preferences);showToast("Render distance · "+distance+" chunks");}
  if(code==="BracketRight"&&!event.repeat){const distance=Math.min(12,worldDistance()+1);const override=worldOverride();if(override)override.distance=distance;else preferences.renderDistance=renderDistance=distance;savePreferences(localStorage,preferences);showToast("Render distance · "+distance+" chunks");}
  if(creativeMode&&code==="KeyZ"&&event.ctrlKey&&!event.repeat){event.preventDefault();const change=blockHistory.undo();if(change){chunkRenderer.rebuildDirty();showToast("Undo");}}
  if(creativeMode&&code==="KeyY"&&event.ctrlKey&&!event.repeat){event.preventDefault();const change=blockHistory.redo();if(change){chunkRenderer.rebuildDirty();showToast("Redo");}}
  if(/^Digit[1-9]$/.test(code))chooseHotbarSlot(Number(code.slice(5))-1);
});
window.addEventListener("keyup",event=>(controllerDispatch?padKeys:keys).delete(mobileDispatch?event.code:resolveKey(preferences.bindings,event.code)));
window.addEventListener("blur",()=>{keys.clear();padKeys.clear();sprintLatched=false;crouchLatched=false;jumpPressed=false;mining=false;tapMineTarget=undefined;runtime.cancel();mobileInput?.reset();simulationClock.reset();});
window.addEventListener("wheel",event=>{
  if(!playing())return;
  chooseHotbarSlot(selectedSlot+(event.deltaY>0?1:-1));
},{passive:true});
window.addEventListener("contextmenu",event=>event.preventDefault());

window.addEventListener("mouseup",event=>{if(touch&&event.isTrusted)return;if(mobileDispatch?event.button===0:preferences.bindings.Break==="Mouse"+event.button){mining=false;tapMineTarget=undefined;runtime.cancel();}});
window.addEventListener("mousedown",event=>{
  if(!playing()||inventoryOpen||settingsPanel.isOpen()||touch&&event.isTrusted)return;
  const button=mobileDispatch?event.button:preferences.bindings.Break==="Mouse"+event.button?0:preferences.bindings.Place==="Mouse"+event.button?2:-1;
  if(button<0)return;event.preventDefault();
  const hit=aimTarget();if(!hit)return;
  if(online){if(button===0||button===2)peer?.edit(aimDirection,button===0?0:blockIdFromKey(blocks[selected].kind));return;}
  if(!creativeMode&&button===0){mining=true;return;}
  const {position:p,normal}=hit;
  if(button===0){removeBlock(p);showToast("Block removed");}
  else if(button===2&&(normal.x||normal.y||normal.z)){
    const x=p.x+normal.x,y=p.y+normal.y,z=p.z+normal.z,player=camera.position;
    if(Math.abs(x-player.x)<.8&&Math.abs(z-player.z)<.8&&Math.abs(y-player.y)<1.8)return;
    addBlock(x,y,z,blocks[selected].kind);
  }
});
const SAVE_KEY_V2="blockxy.creative-world.v2";
const SAVE_KEY_V1="blockxy.creative-world.v1";
function archive():Archive{return {...currentTerrain.save(),runtime:runtime.save(),stamp:Date.now()};}
function persistWorld():void{
  if(online)return;
  if(!worldStarted||saveBlocked)return;
  const data=archive();stamp=data.stamp!;lastAutosave=stamp;
  void checkpoint(data).catch(()=>showToast("IndexedDB unavailable · local backup only"));
  localStorage.setItem(seedKey(currentTerrain.seed),JSON.stringify(data));
}
function saveWorld():void{
  if(saveBlocked){showToast("Save disabled: original save is invalid");return;}
  try{persistWorld();showToast("World saved · "+currentTerrain.editCount+" edits");}
  catch{showToast("Save failed: browser storage is full");}
}
function exportWorld(){
  if(online||saveBlocked)return;
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(archive())],{type:"application/json"}));
  link.download="blockxy-world.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function importWorld(done?:(message:string)=>void){
  if(online)return;
  const input=document.createElement("input");input.type="file";input.accept=".json";
  input.onchange=async()=>{try{
    const file=input.files?.[0];if(!file||file.size>20e6)throw Error();
    const a:Archive=JSON.parse(await file.text()),terrain=decode(a);
    if(!confirm("Replace the current session with the imported world?"))return;
    activateTerrain(terrain);runtime.reset(a.runtime);saveBlocked=false;seedInput.value=terrain.seed;worldStarted=true;
    persistWorld();done?.("Imported and saved "+terrain.seed);showToast("Imported "+terrain.seed);
  }catch{done?.("Invalid backup or storage unavailable");showToast("Invalid backup or storage unavailable");}};input.click();
}
function mountWorldActions(root:HTMLElement){
  const status=document.createElement("p");status.setAttribute("role","status");
  const report=(message:string)=>{status.textContent=message;};
  const actions=document.createElement("div");actions.className="hud-toolbar";root.append(actions,status);
  const seed=currentTerrain.seed;
  const add=(label:string,run:()=>void|Promise<void>,disabled=false)=>{
    const b=document.createElement("button");b.textContent=label;b.disabled=disabled;b.onclick=()=>{try{void Promise.resolve(run()).catch(()=>report("World action failed. Check browser storage."));}catch{report("World action failed. Check browser storage.");}};actions.append(b);return b;
  };
  if(online){report("World backups are available in solo play.");return;}
  add("Save world",()=>{if(!worldStarted||saveBlocked){report("Open a valid world before saving.");return;}persistWorld();report("World saved.");},!worldStarted||saveBlocked);
  add("Export world",()=>exportWorld(),saveBlocked);
  add("Import world",()=>importWorld(report));
  const restore=add("Restore previous backup",async()=>{
    const a=await recover(seed,true);if(!a){report("No previous backup.");return;}
    const terrain=decode(a);if(!confirm("Restore the previous checkpoint for "+seed+"? Current state will be replaced."))return;
    activateTerrain(terrain);runtime.reset(a.runtime);seedInput.value=seed;worldStarted=true;saveBlocked=false;persistWorld();report("Previous checkpoint restored.");
  },true);
  const remove=add("Delete previous backup",async()=>{if(confirm("Delete the previous checkpoint for "+seed+"?")){await deletePrevious(seed);restore.disabled=remove.disabled=true;report("Previous checkpoint deleted.");}},true);
  void recover(seed,true).then(a=>{if(a){restore.disabled=remove.disabled=false;report("Previous checkpoint: "+(a.stamp?new Date(a.stamp).toLocaleString():"undated"));}else report("No previous backup for this seed.");}).catch(()=>report("IndexedDB unavailable."));
  const estimate=document.createElement("p");root.append(estimate);
  void navigator.storage?.estimate?.().then(({usage,quota})=>{estimate.textContent="Browser origin storage: "+((usage??0)/1048576).toFixed(1)+" MiB used"+(quota?" / "+(quota/1048576).toFixed(1)+" MiB estimated quota":"");}).catch(()=>{estimate.textContent="Storage estimate unavailable.";});
}
function activateTerrain(terrain:SeededTerrain):void{
  lighting.clear();terrainStream.dispose();runtime.reset();stamp=0;mining=false;chunkRenderer.clear();clearPhysicsObjects();blockHistory.clear();
  currentTerrain=terrain;voxelWorld.setSource(terrain);terrainStream=new TerrainStream(voxelWorld,terrain);
  camera.position.copy(spawnPosition());Object.assign(playerState,createPlayer(camera.position));cameraInertia.reset();
  playerState.velocity={x:0,y:0,z:0};previousEye.copy(camera.position);simulationClock.reset();
  fluids.reset();fire.reset();
  terrainStream.update(camera.position,Math.min(worldDistance(),preferences.lowMemory?2:12),preferences.lowMemory?1:6);chunkRenderer.updateAroundPlayer(camera.position,Math.min(worldDistance(),preferences.lowMemory?2:12));
}
function loadWorld():void{
  try{
    const raw=stored(seedKey(currentTerrain.seed));
    if(raw){activateTerrain(readSeed(currentTerrain.seed));saveBlocked=false;restoreRuntime(currentTerrain.seed);showToast("Seeded world loaded");return;}
    // Legacy saves are imported only on explicit request, into the currently selected seed.
    const legacy=stored(SAVE_KEY_V2)??stored(SAVE_KEY_V1);
    if(!legacy){showToast("No saved world found");return;}
    const parsed=parseWorldSave(JSON.parse(legacy)),terrain=new SeededTerrain(currentTerrain.seed);
    for(const chunk of parsed.chunks){
      const blocks=new Map(chunk.blocks.map(b=>[b.index,b.id])),o=chunkOrigin(chunk.position);
      for(let i=0;i<16*16*64;i++){
        const p=indexToLocal(i);terrain.record({x:o.x+p.x,y:o.y+p.y,z:o.z+p.z},blocks.get(i)??BlockId.Air);
      }
    }
    activateTerrain(terrain);saveBlocked=false;showToast("Legacy chunks imported · original save retained");
  }catch{showToast("Could not load this world save");}
}
window.addEventListener("pagehide",()=>{gameCamera.cancelPending();try{persistWorld();}catch{/* Storage unavailable. */}});
let lastAutosave=Date.now();
setInterval(()=>{if(worldStarted&&!online&&!saveBlocked&&(worldOverride()?.autosave??preferences.autosave)>0&&Date.now()-lastAutosave>=(worldOverride()?.autosave??preferences.autosave)*1000){lastAutosave=Date.now();try{persistWorld();}catch{showToast("Local backup full · check storage");}}},1000);
const clock=new THREE.Clock();
const cameraArm=new THREE.Vector3();
const localOffset=new THREE.Vector3();
let accumulatedFrame=0, cameraArmLength=0, contextLost=false;
function animate():void{
  requestAnimationFrame(animate);
  pollController();
  accumulatedFrame+=clock.getDelta();
  if(contextLost){accumulatedFrame=0;return;}
  if(!welcome.classList.contains("hidden")){
    const menuQuality={motion:preferences.menuMotion&&!reducedMotion,resolution:preferences.resolution,particles:preferences.particles,flashReduction:preferences.flashReduction};
    const profilePreview=!!MENU_CHARACTER&&menu.profileSceneVisible();
    if(profilePreview){
      menuScene.leave();
      profileScene?.tick(performance.now(),true,!document.hidden,menuQuality);
    }else{
      profileScene?.leave();
      menuScene.tick(performance.now(),preferences.menuScene&&!preferences.lowMemory&&preferences.particles&&menu.sceneVisible(),!document.hidden,menuQuality);
    }
    accumulatedFrame=0;return;
  }
  const limit=document.hidden?preferences.backgroundFps:preferences.fpsLimit;
  if(limit&&accumulatedFrame+0.001<1/limit)return;
  const frameDelta=Math.min(accumulatedFrame,.25);accumulatedFrame=0;
  const delta=Math.min(frameDelta,.05);
  if(playing()&&!inventoryOpen){
    const interpolation=simulationClock.advance(frameDelta,dt=>{
      previousEye.copy(playerState.position);
      physicsTicks++;
      const axes=currentPad?.axes??[];
      const move=stick(axes[0]??0,axes[1]??0,preferences.padDeadzone/100,preferences.padCurve/100);
      const look=stick(axes[2]??0,axes[3]??0,preferences.padDeadzone/100,preferences.padCurve/100);
      camera.rotation.y-=look.x*dt*2*preferences.controllerSensitivity/100*preferences.controllerHorizontal/100*(preferences.padInvertX?-1:1);
      camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-look.y*dt*2*preferences.controllerSensitivity/100*preferences.controllerVertical/100*(preferences.padInvertY?-1:1),-1.55,1.55);
      const joystick=mobileInput?.vector()??{x:0,y:0};
      const input={forward:THREE.MathUtils.clamp(Number(keyDown("KeyW"))-Number(keyDown("KeyS"))-move.y-joystick.y,-1,1),
        right:THREE.MathUtils.clamp(Number(keyDown("KeyD"))-Number(keyDown("KeyA"))+move.x+joystick.x,-1,1),
        vertical:Number(keyDown("Space"))-Number(keyDown("ShiftLeft")||keyDown("ShiftRight")),yaw:camera.rotation.y};
      if(online){peer?.move(input);return;}
      runtime.step(dt,playerState.position,!creativeMode);
      if(mining&&!creativeMode){
        const hit=aimTarget();
        if(!hit||(tapMineTarget&&JSON.stringify(hit.position)!==tapMineTarget)){runtime.cancel();if(tapMineTarget){mining=false;tapMineTarget=undefined;}}
        else{const id=voxelWorld.getBlock(hit.position);if(runtime.mine(hit.position,dt)){audio.play(surfaceSound(id),hit.position,undefined,"breaking");if(tapMineTarget){mining=false;tapMineTarget=undefined;}}}
      }
      if(playerState.health<=0||playerState.position.y< -60){Object.assign(playerState,createPlayer(spawnPosition()));previousEye.copy(playerState.position);cameraInertia.reset();showToast("Respawned");}

      hardLab?.step(dt,playerState.position);
      if(physicsTicks%6===0)fluids.step(playerState.position);
      if(physicsTicks%360===0){
        const eye=voxelAt(playerState.position);
        for(let i=0;i<3;i++){
          const p={x:eye.x+Math.floor(Math.random()*17)-8,y:eye.y-2,z:eye.z+Math.floor(Math.random()*17)-8};
          if(voxelWorld.getBlock(p)===BlockId.Water){audio.play("water",p,undefined,"water");break;}
        }
      }
      if(physicsTicks%60===0){
        fire.step(weather==="rain"||weather==="storm");
        const p=voxelAt(playerState.position), near=[];
        for(let x=p.x-5;x<=p.x+5;x++)for(let y=p.y-3;y<=p.y+3;y++)for(let z=p.z-5;z<=p.z+5;z++)near.push({x,y,z});
        fluids.thermalStep(near,WEATHER[weather].temperature);
      }
      for(const platform of platforms)platform.simulation.advance(dt);
      const movement=sampleMovement(voxelWorld,fluids,playerState);
      if(!creativeMode&&!playerState.grounded&&keyDown("KeyR")){
        playerState.velocity.x+=WEATHER[weather].wind.x*dt*.2;
        playerState.velocity.z+=WEATHER[weather].wind.z*dt*.2;
      }
      for(const {simulation} of platforms){
        if(simulation.supports(playerState.position,playerState.eyeHeight))movement.platformDelta=simulation.delta;
        const h=simulation.supportHeight(playerState.position);
        if(h!==undefined&&(movement.platformHeight===undefined||h>movement.platformHeight))movement.platformHeight=h;
      }
      if(ramps.length)movement.rampHeight=(x,z)=>{
        let height:number|undefined;
        for(const {simulation} of ramps){const h=simulation.heightAt(x,z);if(h!==undefined&&(height===undefined||h>height))height=h;}
        return height;
      };
      if(movement.conveyor)movement.conveyor=runtime.belt(voxelAt({...playerState.position,y:playerState.position.y-playerState.eyeHeight-.1}));
      const wasSwimming=playerState.swimming;
      stepPlayer(playerState,{
        ...input,sprint:sprintActive(),
        jumpPressed,flying:creativeMode, glide:keyDown("KeyR"),slide:keyDown("KeyQ"),
        stance:keyDown("KeyC")?"crawling":crouchActive()?"crouching":"standing",
      },dt,solidAt,movement);
      playerState.position.x=THREE.MathUtils.clamp(playerState.position.x,-WORLD_LIMIT+4,WORLD_LIMIT-4);
      playerState.position.z=THREE.MathUtils.clamp(playerState.position.z,-WORLD_LIMIT+4,WORLD_LIMIT-4);
      if(!wasSwimming&&playerState.swimming){splashCenter.copy(playerState.position);splashAge=0;audio.play("water",playerState.position,undefined,"water");}
      footstepTime+=dt;
      const speed=Math.hypot(playerState.velocity.x,playerState.velocity.z);
      if(playerState.grounded&&speed>1&&footstepTime>(speed>6?.28:.43)){
        const floor=voxelAt({...playerState.position,y:playerState.position.y-playerState.eyeHeight-.1});
        audio.play(surfaceSound(voxelWorld.getBlock(floor)),playerState.position,undefined,"footsteps");footstepTime=0;
      }
      if(mechanics){
        for(const {simulation} of platforms)mechanics.movePlatform(simulation,simulation.position,simulation.halfWidth);
        for(const {simulation} of ramps)mechanics.addStaticMesh(simulation,simulation.geometry());
        mechanics.step(dt,solidAt,WEATHER[weather].wind);
        if(!creativeMode)mechanics.resolvePlayer(playerState,solidAt);
      }
      if(playerState.landingSpeed>0)landingEffect=Math.min(.08,playerState.landingSpeed*.003);
      jumpPressed=false;
    });
    camera.position.copy(previousEye).lerp(playerState.position,interpolation);
  }else{
    simulationClock.reset();
    previousEye.copy(playerState.position);camera.position.copy(playerState.position);
    jumpPressed=false;
  }
  if(reducedMotion||!preferences.cameraSmoothing)cameraInertia.reset();
  // Smooth vertical stance changes while the physical eye and raycast remain authoritative.
  const inertial=cameraInertia.update(camera.position,delta,preferences.cameraSmoothing);
  renderCamera.position.copy(camera.position);
  if(!reducedMotion&&!thirdPerson&&!playerState.grounded)renderCamera.position.y=THREE.MathUtils.clamp(inertial.y,camera.position.y-.12,camera.position.y+.12);
  for(const [entity,mesh] of rigidVisuals){mesh.position.copy(entity.body.translation());mesh.quaternion.copy(entity.body.rotation());}
  for(const {simulation,mesh} of platforms)mesh.position.copy(simulation.position);
  audio.environment(playerState.velocity,liquidOf(voxelWorld.getBlock(voxelAt(camera.position)))==="water",p=>{const cell=voxelAt(p);return solidAt(cell.x,cell.y,cell.z);});
  audio.listener(camera.position,camera.getWorldDirection(lookDirection));
  renderCamera.quaternion.copy(camera.quaternion);
  const moving=Number(Math.hypot(currentPad?.axes[0]??0,currentPad?.axes[1]??0)>preferences.padDeadzone/100||keyDown("KeyW")||keyDown("KeyS")||keyDown("KeyA")||keyDown("KeyD")||Math.hypot(mobileInput?.vector().x??0,mobileInput?.vector().y??0)>.1);
  const sprint=sprintActive();
  const effects=cameraMotion.update(delta,playing()?moving*PLAYER.walkSpeed:0,playerState.grounded&&!creativeMode,sprint);
  renderCamera.fov=!online&&keyDown("Zoom")&&playing()?preferences.zoomFov:preferences.fov+(reducedMotion?0:playerState.swimming?-3:(effects.fov-75)/6*preferences.sprintFov);
  renderCamera.aspect=camera.aspect;
  renderCamera.updateProjectionMatrix();
  peer?.update(delta);
  let count=0;
  for(const d of runtime.drops.values()){
    if(Math.hypot(camera.position.x-d.p.x,camera.position.z-d.p.z)>48)continue;
    pickupTransform.makeRotationY(d.age*2).setPosition(d.p.x,d.p.y+.05*Math.sin(d.age*4),d.p.z);
    pickupMesh.setMatrixAt(count,pickupTransform);
    pickupMesh.setColorAt(count++,new THREE.Color(blocks.find(b=>blockIdFromKey(b.kind)===d.id)?.color??0xffffff));
  }
  pickupMesh.count=count;pickupMesh.instanceMatrix.needsUpdate=true;if(pickupMesh.instanceColor)pickupMesh.instanceColor.needsUpdate=true;
  avatar.visible=thirdPerson;
  avatarHead.rotation.x=camera.rotation.x;
  const swing=Math.sin(runtime.time*10)*Math.min(.6,Math.hypot(playerState.velocity.x,playerState.velocity.z)*.1);
  for(const [i,x] of [-.15,.15,-.39,.39].entries()){
    limbMatrix.makeRotationX(i===3&&mining?-1+Math.sin(runtime.time*18)*.4:(i===0||i===3?1:-1)*swing);
    limbMatrix.setPosition(x,i<2?.24:.94,0);avatarLimbs.setMatrixAt(i,limbMatrix);
  }
  avatarLimbs.instanceMatrix.needsUpdate=true;
  if(creativeMode)selectedName.textContent=blocks[selected].label;else selectedName.textContent=blocks[selected].label+" × "+(runtime.items.get(blockIdFromKey(blocks[selected].kind))??0)+(mining?" · "+Math.round(runtime.progress*100)+"%":"");

  avatar.position.set(camera.position.x,camera.position.y-playerState.eyeHeight,camera.position.z);
  avatar.rotation.y=camera.rotation.y;
  if(thirdPerson||cameraArmLength>.001){
    cameraArm.set(0,0,1).applyQuaternion(camera.quaternion);
    const target=thirdPerson?preferences.cameraDistance:0;
    const limit=cameraArmDistance(camera.position,cameraArm,Math.max(target,cameraArmLength),solidAt);
    cameraArmLength=followDistance(cameraArmLength,target,limit,delta,reducedMotion||!preferences.cameraTransition?0:Math.max(1,preferences.cameraSmoothing));
    if(cameraArmLength<.001)cameraArmLength=0;
    renderCamera.position.addScaledVector(cameraArm,cameraArmLength);
  }else if(!reducedMotion){
    if(preferences.bobbing){localOffset.set(effects.offset.x,effects.offset.y,effects.offset.z).applyQuaternion(camera.quaternion);renderCamera.position.add(localOffset);renderCamera.rotateZ(effects.roll);}
    if(preferences.shake)renderCamera.position.y-=landingEffect;
  }
  avatar.visible=cameraArmLength>.8;
  healthLabel.hidden=creativeMode;
  healthLabel.textContent="Health · "+Math.ceil(playerState.health)+" / 100";
  if(preferences.shake&&!reducedMotion&&!thirdPerson)renderCamera.rotateZ(landingEffect*Math.sin(landingEffect*90));
  landingEffect*=Math.exp(-12*delta);
  const climate=WEATHER[weather];
  const daylight=.2+.8*Math.max(0,Math.cos(runtime.time*Math.PI/600));
  (scene.background as THREE.Color).setHex(0x91c7e4).multiplyScalar(daylight);
  scene.fog!.color.copy(scene.background as THREE.Color);
  sun.target.position.copy(camera.position);sun.target.updateMatrixWorld();
  sun.position.copy(camera.position).add(new THREE.Vector3(-24,38,18));
  sun.intensity+=(climate.light*daylight*preferences.lightingQuality/100-sun.intensity)*Math.min(1,delta*3);
  weatherParticles.visible=preferences.particles&&!reducedMotion&&weather!=="clear";
  if(weatherParticles.visible){
    weatherParticles.material.size=climate.size;
    for(let i=0;i<particleCount;i++){
      const j=i*3;
      particlePositions[j]=((particlePositions[j]+climate.wind.x*delta+15)%30+30)%30-15;
      particlePositions[j+1]=(particlePositions[j+1]-climate.fallSpeed*delta+18)%18;
      particlePositions[j+2]=((particlePositions[j+2]+climate.wind.z*delta+15)%30+30)%30-15;
    }
    weatherGeometry.attributes.position.needsUpdate=true;
    weatherParticles.position.set(camera.position.x,camera.position.y-8,camera.position.z);
  }
  const nearest=fire.burning.reduce<import("./world/coordinates").VoxelPosition|undefined>((best,p)=>
    !best||Math.hypot(camera.position.x-p.x,camera.position.y-p.y,camera.position.z-p.z)<Math.hypot(camera.position.x-best.x,camera.position.y-best.y,camera.position.z-best.z)?p:best,undefined);
  smoke.visible=preferences.particles&&!reducedMotion&&!!nearest;
  flameLight.intensity=preferences.flashReduction?THREE.MathUtils.lerp(flameLight.intensity,nearest?4:0,Math.min(1,delta*2)):nearest?4:0;
  if(nearest){
    flameLight.position.copy(nearest);smoke.position.copy(nearest);
    for(let i=0;i<32;i++){
      const age=(clock.elapsedTime*.55+i/32)%1;
      smokePositions[i*3]=Math.sin(i*2.399+age)*age*.6+climate.wind.x*age*.15;
      smokePositions[i*3+1]=age*2.8;smokePositions[i*3+2]=Math.cos(i*2.399+age)*age*.6;
    }
    smokeGeo.attributes.position.needsUpdate=true;
  }
  splashAge+=delta;splash.visible=preferences.particles&&!reducedMotion&&splashAge<.55;
  if(splash.visible){
    splash.position.copy(splashCenter);
    for(let i=0;i<splashMotion.length;i++){
      const v=splashMotion[i];splashPositions[i*3]=v.x*splashAge;splashPositions[i*3+1]=v.y*splashAge-4*splashAge*splashAge;
      splashPositions[i*3+2]=v.z*splashAge;
    }
    splashGeo.attributes.position.needsUpdate=true;
  }
  if(preferences.adaptiveGraphics&&quality.record(frameDelta,quality.samples.length===119?chunkRenderer.bytes+voxelWorld.loadedChunkCount*16384:0,Math.min(preferences.adaptiveTarget,preferences.fpsLimit||preferences.adaptiveTarget),preferences.memoryBudget,preferences.chunkBudget)){
    applyGraphics();
  }
  const radius=Math.min(worldDistance(),preferences.adaptiveGraphics?quality.limit:12,preferences.lowMemory?2:12);
  if(terrainStream.update(camera.position,radius,preferences.lowMemory?1:preferences.adaptiveGraphics?quality.budget:preferences.chunkBudget)){fluids.pruneUnloaded();lighting.prune();}
  if(physicsTicks%3===0||!playing())lighting.update();
  chunkRenderer.updateAroundPlayer(camera.position,radius);
  const target=playing()&&!inventoryOpen?aimTarget():undefined;outline.visible=!!target;
  if(target)outline.position.copy(target.position);
  if(preferences.coordinates||preferences.fps||preferences.ping||preferences.cps){
    statsTime+=frameDelta;statsFrames++;
    if(statsTime>=.5){
      quickStats.textContent=[...(preferences.fps?["FPS "+Math.round(statsFrames/statsTime)]:[]),...(preferences.ping?["PING "+(peer?.ping!==undefined?Math.round(peer.ping)+" ms":online?"—":"Offline")]:[]),...(preferences.cps?["CPS "+gameClicks.count(performance.now())]:[]),...(preferences.coordinates?["XYZ "+[camera.position.x,camera.position.y,camera.position.z].map(n=>n.toFixed(1)).join(" / ")]:[])].join("\n");
      statsTime=0;statsFrames=0;
    }
  }
  updatePerformance(frameDelta);
  chunkDebug.visible=preferences.chunkBorders;
  if(chunkDebug.visible){const p=playerState.position;const x=Math.floor((p.x+.5)/16)*16-.5,y=Math.floor((p.y+.5)/64)*64-.5,z=Math.floor((p.z+.5)/16)*16-.5;chunkDebug.box.min.set(x,y,z);chunkDebug.box.max.set(x+16,y+64,z+16);}
  collisionDebug.visible=preferences.collisionBoxes&&thirdPerson;
  if(collisionDebug.visible){const p=playerState.position;collisionDebug.box.min.set(p.x-PLAYER.radius,p.y-playerState.eyeHeight,p.z-PLAYER.radius);collisionDebug.box.max.set(p.x+PLAYER.radius,p.y+.1,p.z+PLAYER.radius);}
  if(composer&&renderPass){renderPass.camera=renderCamera;composer.render();}else renderer.render(scene,renderCamera);
  gameCamera.frame(renderer.domElement,performance.now(),playing()&&!inventoryOpen&&!document.hidden);
}
const chunkDebug=new THREE.Box3Helper(new THREE.Box3(),0xffff55), collisionDebug=new THREE.Box3Helper(new THREE.Box3(),0xff5533);
scene.add(chunkDebug,collisionDebug);chunkDebug.visible=collisionDebug.visible=false;
const quickStats=document.querySelector<HTMLElement>("#quick-stats")!;
let statsTime=0,statsFrames=0;
const gameClicks=new ClickWindow();
window.addEventListener("pointerdown",event=>{if(event.isTrusted&&playing()&&!inventoryOpen&&!settingsPanel.isOpen()&&(event.button===0||event.button===2))gameClicks.record(performance.now());});
let composer:EffectComposer|undefined,renderPass:RenderPass|undefined,fxaa:ShaderPass|undefined,outputPass:OutputPass|undefined;
const frameHistory:number[]=[];
function updateAntialias(){
  if(!preferences.antialias||preferences.lowMemory||preferences.adaptiveGraphics&&quality.pressure){
    if(composer){composer.dispose();renderPass?.dispose();fxaa?.dispose();outputPass?.dispose();composer=renderPass=fxaa=outputPass=undefined;}
    return;
  }
  if(!composer){composer=new EffectComposer(renderer);renderPass=new RenderPass(scene,camera);outputPass=new OutputPass();fxaa=new ShaderPass(FXAAShader);composer.addPass(renderPass);composer.addPass(outputPass);composer.addPass(fxaa);}
  composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);
  const size=renderer.getDrawingBufferSize(new THREE.Vector2());fxaa!.uniforms.resolution.value.set(1/size.x,1/size.y);
}
function applyGraphics(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)*Math.min(preferences.lowMemory?.65:1.5,preferences.resolution/100)*(preferences.adaptiveGraphics?quality.scale:1));
  renderer.shadowMap.enabled=preferences.shadows&&(!preferences.adaptiveGraphics||quality.scale>.7)&&!preferences.lowMemory;
  updateAntialias();
  chunkRenderer.setAmbientOcclusion(preferences.ambientOcclusion&&!preferences.lowMemory&&!(preferences.adaptiveGraphics&&quality.pressure),preferences.adaptiveGraphics&&quality.pressure?1:preferences.meshDetail);
}
function applyPreferences(p:Preferences){
  if(!worldStarted&&p.defaultSeed&&p.defaultSeed!==preferences.defaultSeed)seedInput.value=normalizeSeed(p.defaultSeed);
  const oldMode=worldOverride()?.mode;
  preferences=structuredClone(p);
  const mode=worldOverride()?.mode;if(mode&&mode!==oldMode){creativeMode=mode==="creative";playerState.velocity.y=0;updateMode();}sprintLatched=false;crouchLatched=false;keys.clear();padKeys.clear();mobileInput?.reset();mining=false;tapMineTarget=undefined;
  renderDistance=p.renderDistance;
  if(!p.adaptiveGraphics)quality.reset();
  thirdPerson=p.cameraView==="third";
  reducedMotion=p.reducedMotion||matchMedia("(prefers-reduced-motion: reduce)").matches;
  camera.fov=p.fov;camera.updateProjectionMatrix();
  applyGraphics();
  applyTexturePack(p.texturePack,p.blockAtlas);toolkitEffects.refresh();
  chunkRenderer.setVisualQuality(p.textureFiltering==="linear",p.waterQuality==="reflective",p.waterOpacity/100);
  if(sun.shadow.mapSize.x!==p.shadowResolution){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(p.shadowResolution,p.shadowResolution);}
  Object.assign(sun.shadow.camera,{left:-p.shadowDistance,right:p.shadowDistance,top:p.shadowDistance,bottom:-p.shadowDistance});sun.shadow.camera.updateProjectionMatrix();
  if(scene.fog instanceof THREE.Fog){scene.fog.near=p.fogDistance*.36;scene.fog.far=p.fogDistance;}
  for(const [geometry,count] of [[weatherGeometry,particleCount],[smokeGeo,32],[splashGeo,24]] as const)geometry.setDrawRange(0,Math.ceil(count*p.particleDensity/100));
  perfOverlay.classList.toggle("hidden",!(p.diagnostics||p.frameGraph||p.physicsDebug||p.lightingDebug));perfFrames=0;perfElapsed=0;
  mobileInput?.refresh();
  document.querySelector<HTMLElement>(".help")!.textContent=`${bindingLabel(p.bindings.KeyW)} / ${bindingLabel(p.bindings.KeyA)} / ${bindingLabel(p.bindings.KeyS)} / ${bindingLabel(p.bindings.KeyD)} MOVE · ${bindingLabel(p.bindings.Space)} JUMP / UP · ${bindingLabel(p.bindings.Break)} BREAK · ${bindingLabel(p.bindings.Place)} PLACE · ${bindingLabel(p.bindings.KeyE)} INVENTORY · ${bindingLabel(p.bindings.F3)} DIAGNOSTICS · J TOOLKIT`;
  audio.configure(p);
  const style=document.documentElement.style;
  for(const [key,value] of Object.entries({"aim-size":p.crosshairSize+"px","aim-thickness":p.crosshairThickness+"px","aim-color":p.crosshairColor,"aim-opacity":p.crosshairOpacity/100,"hud-opacity":p.hudOpacity/100,"ui-scale":p.uiScale/100,"hotbar-scale":p.hotbarScale/100,"text-scale":p.textScale/100*(p.largeText?1.2:1),"access-text":p.textScale/100}))style.setProperty("--"+key,String(value));
  document.body.dataset.palette=p.colorPalette;
  soundCue.hidden=true;
  crosshair.dataset.shape=p.crosshairShape;
  selectedName.hidden=!p.blockName;quickStats.hidden=!(p.coordinates||p.fps||p.ping||p.cps);
  document.body.classList.toggle("theme-dark",p.theme==="dark");
  document.body.classList.toggle("settings-large",p.largeText);
  document.body.classList.toggle("settings-contrast",p.highContrast);
  document.body.classList.toggle("settings-reduced",reducedMotion);
  document.body.classList.toggle("menu-static",!p.menuMotion||p.lowMemory||!p.particles);
  for(const el of document.querySelectorAll<HTMLElement>(".block-menu [title],.block-menu [data-tooltip]")){
    el.dataset.tooltip??=el.title;el.title=p.tooltips?el.dataset.tooltip:"";
  }
}
const settingsPanel=mountSettings(()=>({...preferences,renderDistance}),p=>{
  applyPreferences(p);const saved=savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},p);if(saved)void menu.syncFriendPreference().catch(()=>showToast("Friend request preference will sync when the social service reconnects."));return saved;
},p=>{void audio.preview(p).catch(()=>showToast("Audio unavailable"));},mountWorldActions,()=>currentTerrain.seed,()=>{
  const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory;
  const cores=navigator.hardwareConcurrency,maxTexture=renderer.capabilities.maxTextureSize;
  return {description:`Memory hint: ${memory??"unknown"} GiB · logical cores: ${cores||"unknown"} · max texture: ${maxTexture}`,tier:recommendedTier(memory,cores,maxTexture)};
},downloadAtlasTemplate);
const captureLibrary=new LocalCaptureLibrary();
const screenshotButton=document.querySelector<HTMLButtonElement>("#camera-screenshot")!;
const recordButton=document.querySelector<HTMLButtonElement>("#camera-record")!;
const recordingIndicator=document.querySelector<HTMLElement>("#camera-recording-indicator")!;
const gameCamera=new GameCamera(captureLibrary,showToast,()=>{
  recordButton.disabled=gameCamera.recordingActive||!gameCamera.videoSupported;
  recordingIndicator.hidden=!gameCamera.recordingActive;
  recordingIndicator.textContent="● Recording / saving";
});
recordButton.disabled=!gameCamera.videoSupported;
if(!gameCamera.videoSupported)recordButton.textContent="Video recording unavailable";
document.querySelector("#camera-status")!.addEventListener("click",()=>{if(welcome.classList.contains("hidden")&&!contextLost)gameCamera.screenshot("status");});
screenshotButton.addEventListener("click",()=>{if(welcome.classList.contains("hidden")&&!contextLost)gameCamera.screenshot();});
recordButton.addEventListener("click",()=>{
  if(!welcome.classList.contains("hidden")||contextLost||!gameCamera.videoSupported)return;
  gameCamera.start();enterPlay();
});
const menu=mountMenu({openSettings:settingsPanel.open,closeSettings:settingsPanel.close,online,captureLibrary,
  profileStorage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},
  savedWorlds:()=>listSavedWorlds({get length(){return localStorage.length;},key:index=>localStorage.key(index)},checkpointKeys),
});
document.addEventListener("pointerlockerror",()=>{
  gameCamera.cancelPending();
  if(!welcome.classList.contains("hidden"))menu.entryError("Could not enter the world. Select Play and try again.");
  else showToast("Could not lock the pointer. Try resuming again.");
});
const menuScene=new MenuSceneHost(renderer,document.querySelector<HTMLElement>(".character-panel")!,document.querySelector<HTMLElement>("#game")!,()=>{renderer.setSize(innerWidth,innerHeight);applyGraphics();});
const profileScene=MENU_CHARACTER?new MenuSceneHost(renderer,document.querySelector<HTMLElement>(".profile-character")!,document.querySelector<HTMLElement>("#game")!,()=>{renderer.setSize(innerWidth,innerHeight);applyGraphics();},async()=>{
  const asset=MENU_CHARACTER;if(!asset)throw Error("No profile character asset configured.");
  const {ProfileCharacterScene}=await import("./profile-character-scene");
  return (renderer,panel)=>new ProfileCharacterScene(renderer,panel,asset);
}):undefined;
const syncMenuVisibility=()=>{document.body.classList.toggle("menu-background-paused",document.hidden);if(document.hidden)gameCamera.cancelPending();};
document.addEventListener("visibilitychange",syncMenuVisibility);syncMenuVisibility();
document.querySelector("#pause-settings")!.addEventListener("click",()=>settingsPanel.open());
for(const kind of ["pointerdown","keydown"])document.addEventListener(kind,()=>document.body.classList.remove("controller-navigation"),{capture:true});
for(const event of ["focus","blur","visibilitychange"]) {
  (event==="visibilitychange"?document:window).addEventListener(event,()=>audio.refreshVolume());
}
renderer.domElement.addEventListener("webglcontextlost",event=>{
  event.preventDefault();contextLost=true;gameCamera.cancelPending();menuScene.contextLost();profileScene?.contextLost();if(playing())leavePlay();showToast("Graphics context lost · waiting for recovery");
});
renderer.domElement.addEventListener("webglcontextrestored",()=>{
  contextLost=false;renderer.setSize(innerWidth,innerHeight);if(preferences.autoRecovery){quality.scale=.5;quality.limit=2;quality.budget=1;quality.pressure=true;}
  applyGraphics();showToast("Graphics context restored");
});
const toolkitEffects=mountToolkitEffects(()=>preferences,playing,renderer.domElement);
const toolkit=mountToolkit(()=>preferences,enabled=>{const p={...preferences,keyboardEnabled:enabled};applyPreferences(p);savePreferences(localStorage,p);},()=>!settingsPanel.isOpen()&&!inventoryOpen,()=>{if(playing())leavePlay();});
const toolkitButton=document.createElement("button");toolkitButton.type="button";toolkitButton.className="toolkit-touch-open";toolkitButton.textContent="Toolkit";toolkitButton.title="Open toolkit (J)";toolkitButton.onclick=toolkit.open;document.querySelector("#game")!.append(toolkitButton);
applyPreferences(preferences);
updateMode();
animate();
window.addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);applyGraphics();
});
