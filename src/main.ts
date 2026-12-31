import { mountSettings } from "./settings/panel";
import { loadPreferences, savePreferences, type Preferences } from "./settings/preferences";
import { mountMenu } from "./menu";
import {Illumination} from "./world/illumination";
import {Runtime,intersects} from "./world/runtime";
import {checkpoint,recover,decode,type Archive} from "./world/archive";
import {Quality} from "./world/quality";
import {Peer} from "./world/peer";
import * as THREE from "three";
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
const seedKey=(seed:string)=>"blockxy.world.v3:"+encodeURIComponent(seed);
const randomSeed=()=>Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(36)).join("-");
function stored(key:string):string|null{try{return localStorage.getItem(key);}catch{return null;}}
const initialSeed=normalizeSeed(new URLSearchParams(location.search).get("seed")??stored(SEED_LAST)??randomSeed());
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
let preferences=loadPreferences({getItem:key=>stored(key)});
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
terrainStream.update(camera.position,renderDistance,6);
chunkRenderer.updateAroundPlayer(camera.position,renderDistance);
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
let creativeMode=true;
let inventoryOpen=false;
let toastTimer=0;
const toast=document.querySelector<HTMLElement>("#toast")!;
const perfOverlay=document.querySelector<HTMLElement>("#perf-overlay")!;
let perfFrames=0;
let perfElapsed=0;
function updatePerformance(delta:number):void{
  if(perfOverlay.classList.contains("hidden"))return;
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
    `DISTANCE  ${renderDistance} chunks`,
    `SEED      ${currentTerrain.seed}`,
    `EDITS     ${currentTerrain.editCount}`,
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
  if(online){
    worldStarted=true;peer??=new Peer(scene,playerState,voxelWorld,activateTerrain,showToast);enterPlay();return;
  }
  const seed=normalizeSeed(seedInput.value);
  if(seed!==currentTerrain.seed){
    try{activateTerrain(readSeed(seed));saveBlocked=false;restoreRuntime(seed);}catch{showToast("Invalid saved seed! Choose another seed.");return;}
  }
  seedInput.value=currentTerrain.seed;worldStarted=true;
  if(saveBlocked)showToast("Save invalid; write disabled to protect original");
  try{localStorage.setItem(SEED_LAST,currentTerrain.seed);}catch{/* Storage unavailable. */}
  const url=new URL(location.href);url.searchParams.set("seed",currentTerrain.seed);history.replaceState(null,"",url);
  enterPlay();
  if(!saveBlocked)void recover(seed).then(a=>{
    if(a&&a.seed===seed&&(a.stamp??0)>stamp&&currentTerrain.seed===seed&&(!currentTerrain.editCount||stamp>0)){activateTerrain(decode(a));runtime.reset(a.runtime);stamp=a.stamp??0;showToast("Checkpoint restored");}
  }).catch(()=>{});
});
document.querySelector("#resume-button")!.addEventListener("click",()=>enterPlay());
document.querySelector("#return-menu-button")!.addEventListener("click",()=>{
  if(!online){
    try{persistWorld();}catch{showToast("Local backup full · export your world first");return;}
  }
  const url=new URL(location.href);
  url.searchParams.delete("room");
  location.assign(url);
});
document.querySelector("#inventory-close")!.addEventListener("click",closeInventory);
controls.addEventListener("lock",()=>{
  void audio.enable().catch(()=>{});
  welcome.classList.add("hidden");pause.classList.add("hidden");
  hud.classList.remove("hidden");crosshair.style.display="block";
});
controls.addEventListener("unlock",()=>{mining=false;runtime.cancel();keys.clear();sprintLatched=false;crouchLatched=false;
  if(inventoryOpen)return;
  if(welcome.classList.contains("hidden"))pause.classList.remove("hidden");
  crosshair.style.display="none";
});

const keys=new Set<string>();
let sprintLatched=false,crouchLatched=false;
const sprintActive=()=>preferences.sprintToggle?sprintLatched:keys.has("ControlLeft")||keys.has("ControlRight");
const crouchActive=()=>preferences.crouchToggle?crouchLatched:keys.has("ShiftLeft")||keys.has("ShiftRight");
const touch=matchMedia("(pointer: coarse)").matches;
let touchPlaying=false;
function playing(){return touch?touchPlaying:controls.isLocked;}
function enterPlay(){
  if(!touch){controls.lock();return;}
  touchPlaying=true;controls.dispatchEvent({type:"lock"});
}
function leavePlay(){
  if(!touch){controls.unlock();return;}
  touchPlaying=false;controls.dispatchEvent({type:"unlock"});
}
if(touch){
  const panel=document.createElement("div");panel.className="touch-pad";hud.append(panel);
  for(const [label,code] of [["←","KeyA"],["↑","KeyW"],["↓","KeyS"],["→","KeyD"],["Up","Space"],["Down","ShiftLeft"],["Mine","left"],["Place","right"],["Bag","KeyE"],["Mode","KeyG"],["Ⅱ","pause"]]){
    const b=document.createElement("button");b.textContent=label;panel.append(b);
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);
      if(code==="pause"){leavePlay();return;}
      if(code==="left"||code==="right")window.dispatchEvent(new MouseEvent("mousedown",{button:code==="left"?0:2}));
      else window.dispatchEvent(new KeyboardEvent("keydown",{code}));
    };
    b.onlostpointercapture=()=>{
      if(code==="left")window.dispatchEvent(new MouseEvent("mouseup"));
      else keys.delete(code);
    };
  }
  const canvas=renderer.domElement;canvas.style.touchAction="none";
  let drag:{id:number;x:number;y:number}|undefined;
  canvas.onpointerdown=e=>{if(playing()){canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};}};
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||!playing())return;
    camera.rotation.y-=(e.clientX-drag.x)*.005*preferences.sensitivity/80*preferences.horizontal/100;
    camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-(e.clientY-drag.y)*.005*preferences.sensitivity/80*preferences.vertical/100*(preferences.invertY?-1:1),-1.55,1.55);
    drag.x=e.clientX;drag.y=e.clientY;
  };
  canvas.onlostpointercapture=()=>{drag=undefined;};
}

const simulationClock=new FixedClock();
const playerState=createPlayer(camera.position);
const cameraMotion=new CameraMotion();
const renderCamera=camera.clone();
let jumpPressed=false, thirdPerson=false, reducedMotion=false;
let landingEffect=0;
let weather:WeatherKind="clear";
const fluids=new FluidSimulator(voxelWorld), fire=new FireSimulator(voxelWorld);

const audio=new SpatialSound();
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
    showToast("Physics lab · "+hardLab.name+" · J to interact");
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
  if(event.target instanceof HTMLInputElement)return;
  if(["Space","ArrowUp","ArrowDown"].includes(event.code))event.preventDefault();
  if(online&&["KeyG","KeyB","KeyH","KeyP","KeyJ","KeyZ","KeyY","KeyL","KeyF"].includes(event.code))return;
  if(event.ctrlKey&&event.code==="KeyS"&&online){event.preventDefault();return;}
  if(event.altKey&&event.code==="KeyE"&&!online){
    event.preventDefault();const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(archive())],{type:"application/json"}));link.download="blockxy-world.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);return;
  }
  if(event.altKey&&event.code==="KeyI"&&!online){
    event.preventDefault();const input=document.createElement("input");input.type="file";input.accept=".json";
    input.onchange=async()=>{try{
      const file=input.files?.[0];if(!file||file.size>20e6)throw Error();
      const a:Archive=JSON.parse(await file.text());const terrain=decode(a);
      if(!confirm("Replace the current session with the imported world?"))return;
      activateTerrain(terrain);runtime.reset(a.runtime);saveBlocked=false;seedInput.value=terrain.seed;worldStarted=true;showToast("Imported "+terrain.seed);
    }catch{showToast("Invalid world backup");}};input.click();return;
  }
  if(event.code==="KeyF"&&!event.repeat&&playing()){const hit=aimTarget();if(hit&&runtime.rotate(hit.position))showToast("Conveyor rotated");}
  keys.add(event.code);
  if(playing()&&!event.repeat){
    if(preferences.sprintToggle&&(event.code==="ControlLeft"||event.code==="ControlRight"))sprintLatched=!sprintLatched;
    if(!creativeMode&&preferences.crouchToggle&&(event.code==="ShiftLeft"||event.code==="ShiftRight"))crouchLatched=!crouchLatched;
  }
  if(event.code==="Space"&&!event.repeat&&playing())jumpPressed=true;
  if(event.code==="KeyV"&&!event.repeat&&playing()){thirdPerson=!thirdPerson;showToast(thirdPerson?"Third-person camera":"First-person camera");}
  if(event.code==="KeyM"&&!event.repeat&&playing()){preferences.reducedMotion=!preferences.reducedMotion;applyPreferences(preferences);savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},preferences);showToast(reducedMotion?"Camera motion reduced":"Camera motion enabled");}
  if(event.code==="KeyH"&&!event.repeat&&playing())void cycleHardLab();
  if(event.code==="KeyJ"&&!event.repeat&&playing()&&hardLab){hardLab.action();showToast(hardLab.status);}
  if(event.code==="KeyT"&&!event.repeat&&playing()){weather=cycleWeather(weather);showToast("Weather · "+weather);}
  if(event.code==="KeyB"&&!event.repeat&&playing())void spawnRigid(event.shiftKey?"ball":event.altKey?"spring":event.ctrlKey?"lever":"box");
  if(event.code==="KeyP"&&!event.repeat&&playing()&&event.shiftKey&&ramps.length<4){
    const p=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3));
    const simulation=new RampSurface({x:p.x,y:camera.position.y-playerState.eyeHeight,z:p.z});
    const data=simulation.geometry(),geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(data.positions,3));geometry.setIndex(new THREE.BufferAttribute(data.indices,1));
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xb99d75,roughness:.9,flatShading:true}));
    mesh.castShadow=true;mesh.receiveShadow=true;effectsGroup.add(mesh);ramps.push({simulation,mesh});
  }else if(event.code==="KeyP"&&!event.repeat&&playing()&&!event.shiftKey&&platforms.length<4){
    const p=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3));
    const simulation=new MovingPlatform({x:p.x,y:p.y-1,z:p.z});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(3,.3,3),new THREE.MeshStandardMaterial({color:0x748ea5}));
    mesh.position.copy(simulation.position);mesh.castShadow=true;effectsGroup.add(mesh);platforms.push({simulation,mesh});
  }
  if(event.code==="KeyX"&&!event.repeat&&playing()&&!physicsLoading)clearPhysicsObjects();
  if(event.code==="KeyE"&&!event.repeat){if(inventoryOpen)closeInventory();else if(playing())openInventory();}
  if(event.code==="Escape"&&inventoryOpen){closeInventory();event.stopPropagation();}
  if(event.code==="KeyG"&&!event.repeat){creativeMode=!creativeMode;sprintLatched=false;crouchLatched=false;blockHistory.clear();runtime.cancel();mining=false;playerState.velocity.y=0;updateMode();showToast(creativeMode?"Creative mode enabled":"Survival mode enabled");}
  if(event.code==="F3"){event.preventDefault();perfOverlay.classList.toggle("hidden");perfFrames=0;perfElapsed=0;}
  if(event.code==="BracketLeft"&&!event.repeat){renderDistance=Math.max(1,renderDistance-1);preferences.renderDistance=renderDistance;savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},preferences);terrainStream.update(camera.position,renderDistance);chunkRenderer.updateAroundPlayer(camera.position,renderDistance);showToast("Render distance · "+renderDistance+" chunks");}
  if(event.code==="BracketRight"&&!event.repeat){renderDistance=Math.min(12,renderDistance+1);preferences.renderDistance=renderDistance;savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},preferences);terrainStream.update(camera.position,renderDistance);chunkRenderer.updateAroundPlayer(camera.position,renderDistance);showToast("Render distance · "+renderDistance+" chunks");}
  if(event.code==="KeyS"&&event.ctrlKey){event.preventDefault();saveWorld();}
  if(event.code==="KeyL"&&event.ctrlKey){event.preventDefault();loadWorld();}
  if(creativeMode&&event.code==="KeyZ"&&event.ctrlKey&&!event.repeat){event.preventDefault();const change=blockHistory.undo();if(change){chunkRenderer.rebuildDirty();showToast("Undo");}}
  if(creativeMode&&event.code==="KeyY"&&event.ctrlKey&&!event.repeat){event.preventDefault();const change=blockHistory.redo();if(change){chunkRenderer.rebuildDirty();showToast("Redo");}}
  if(/^Digit[1-9]$/.test(event.code))chooseHotbarSlot(Number(event.code.slice(5))-1);
});
window.addEventListener("keyup",event=>keys.delete(event.code));
window.addEventListener("blur",()=>{keys.clear();sprintLatched=false;crouchLatched=false;jumpPressed=false;simulationClock.reset();});
window.addEventListener("wheel",event=>{
  if(!playing())return;
  chooseHotbarSlot(selectedSlot+(event.deltaY>0?1:-1));
},{passive:true});
window.addEventListener("contextmenu",event=>event.preventDefault());

window.addEventListener("mouseup",()=>{mining=false;runtime.cancel();});
window.addEventListener("mousedown",event=>{
  if(!playing()||inventoryOpen||touch&&event.isTrusted)return;
  const hit=aimTarget();if(!hit)return;
  if(online){if(event.button===0||event.button===2)peer?.edit(aimDirection,event.button===0?0:blockIdFromKey(blocks[selected].kind));return;}
  if(!creativeMode&&event.button===0){mining=true;return;}
  const {position:p,normal}=hit;
  if(event.button===0){removeBlock(p);showToast("Block removed");}
  else if(event.button===2&&(normal.x||normal.y||normal.z)){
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
  const data=archive();stamp=data.stamp!;
  void checkpoint(data).catch(()=>showToast("IndexedDB unavailable · local backup only"));
  localStorage.setItem(seedKey(currentTerrain.seed),JSON.stringify(data));
}
function saveWorld():void{
  if(saveBlocked){showToast("Save disabled: original save is invalid");return;}
  try{persistWorld();showToast("World saved · "+currentTerrain.editCount+" edits");}
  catch{showToast("Save failed: browser storage is full");}
}
function activateTerrain(terrain:SeededTerrain):void{
  lighting.clear();terrainStream.dispose();runtime.reset();stamp=0;mining=false;chunkRenderer.clear();clearPhysicsObjects();blockHistory.clear();
  currentTerrain=terrain;voxelWorld.setSource(terrain);terrainStream=new TerrainStream(voxelWorld,terrain);
  camera.position.copy(spawnPosition());Object.assign(playerState,createPlayer(camera.position));cameraInertia.reset();
  playerState.velocity={x:0,y:0,z:0};previousEye.copy(camera.position);simulationClock.reset();
  fluids.reset();fire.reset();
  terrainStream.update(camera.position,renderDistance,6);chunkRenderer.updateAroundPlayer(camera.position,renderDistance);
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
window.addEventListener("pagehide",()=>{try{persistWorld();}catch{/* Storage unavailable. */}});
setInterval(()=>{if(worldStarted&&!online&&!saveBlocked)try{persistWorld();}catch{showToast("Local backup full · check storage");}},30000);
const clock=new THREE.Clock();
const cameraArm=new THREE.Vector3();
const localOffset=new THREE.Vector3();
function animate():void{
  requestAnimationFrame(animate);
  const frameDelta=clock.getDelta();
  if(!welcome.classList.contains("hidden"))return;
  const delta=Math.min(frameDelta,.05);
  if(playing()&&!inventoryOpen){
    const interpolation=simulationClock.advance(frameDelta,dt=>{
      previousEye.copy(playerState.position);
      physicsTicks++;
      const pad=navigator.getGamepads?.()[0];
      const axis=(i:number)=>Math.abs(pad?.axes[i]??0)>.15?pad!.axes[i]:0;
      camera.rotation.y-=axis(2)*dt*2;camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-axis(3)*dt*2,-1.55,1.55);
      const input={forward:THREE.MathUtils.clamp(Number(keys.has("KeyW"))-Number(keys.has("KeyS"))-axis(1),-1,1),
        right:THREE.MathUtils.clamp(Number(keys.has("KeyD"))-Number(keys.has("KeyA"))+axis(0),-1,1),
        vertical:Number(keys.has("Space")||!!pad?.buttons[0].pressed)-Number(keys.has("ShiftLeft")||keys.has("ShiftRight")||!!pad?.buttons[1].pressed),yaw:camera.rotation.y};
      if(online){peer?.move(input);return;}
      runtime.step(dt,playerState.position,!creativeMode);
      if(mining&&!creativeMode){
        const hit=aimTarget();if(!hit)runtime.cancel();
        else{const id=voxelWorld.getBlock(hit.position);if(runtime.mine(hit.position,dt))audio.play(surfaceSound(id),hit.position,undefined,"breaking");}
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
      if(!creativeMode&&!playerState.grounded&&keys.has("KeyR")){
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
        jumpPressed,flying:creativeMode, glide:keys.has("KeyR"),slide:keys.has("KeyQ"),
        stance:keys.has("KeyC")?"crawling":crouchActive()?"crouching":"standing",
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
  if(reducedMotion)cameraInertia.reset();
  // Smooth vertical stance changes while the physical eye and raycast remain authoritative.
  const inertial=cameraInertia.update(camera.position,delta);
  renderCamera.position.copy(camera.position);
  if(!reducedMotion&&!thirdPerson&&!playerState.grounded)renderCamera.position.y=THREE.MathUtils.clamp(inertial.y,camera.position.y-.12,camera.position.y+.12);
  for(const [entity,mesh] of rigidVisuals){mesh.position.copy(entity.body.translation());mesh.quaternion.copy(entity.body.rotation());}
  for(const {simulation,mesh} of platforms)mesh.position.copy(simulation.position);
  audio.environment(playerState.velocity,liquidOf(voxelWorld.getBlock(voxelAt(camera.position)))==="water",p=>{const cell=voxelAt(p);return solidAt(cell.x,cell.y,cell.z);});
  audio.listener(camera.position,camera.getWorldDirection(lookDirection));
  renderCamera.quaternion.copy(camera.quaternion);
  const moving=Number(keys.has("KeyW")||keys.has("KeyS")||keys.has("KeyA")||keys.has("KeyD"));
  const sprint=sprintActive();
  const effects=cameraMotion.update(delta,playing()?moving*PLAYER.walkSpeed:0,playerState.grounded&&!creativeMode,sprint);
  renderCamera.fov=preferences.fov+(reducedMotion?0:playerState.swimming?-3:effects.fov-75);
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
  if(thirdPerson){
    cameraArm.set(0,0,1).applyQuaternion(camera.quaternion);
    const distance=cameraArmDistance(camera.position,cameraArm,4,solidAt);
    renderCamera.position.addScaledVector(cameraArm,distance);
  }else if(!reducedMotion){
    if(preferences.bobbing){localOffset.set(effects.offset.x,effects.offset.y,effects.offset.z).applyQuaternion(camera.quaternion);renderCamera.position.add(localOffset);renderCamera.rotateZ(effects.roll);}
    if(preferences.shake)renderCamera.position.y-=landingEffect;
  }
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
  sun.intensity+=(climate.light*daylight-sun.intensity)*Math.min(1,delta*3);
  weatherParticles.visible=preferences.particles&&weather!=="clear";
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
  smoke.visible=preferences.particles&&!!nearest;
  flameLight.intensity=nearest?4:0;
  if(nearest){
    flameLight.position.copy(nearest);smoke.position.copy(nearest);
    for(let i=0;i<32;i++){
      const age=(clock.elapsedTime*.55+i/32)%1;
      smokePositions[i*3]=Math.sin(i*2.399+age)*age*.6+climate.wind.x*age*.15;
      smokePositions[i*3+1]=age*2.8;smokePositions[i*3+2]=Math.cos(i*2.399+age)*age*.6;
    }
    smokeGeo.attributes.position.needsUpdate=true;
  }
  splashAge+=delta;splash.visible=preferences.particles&&splashAge<.55;
  if(splash.visible){
    splash.position.copy(splashCenter);
    for(let i=0;i<splashMotion.length;i++){
      const v=splashMotion[i];splashPositions[i*3]=v.x*splashAge;splashPositions[i*3+1]=v.y*splashAge-4*splashAge*splashAge;
      splashPositions[i*3+2]=v.z*splashAge;
    }
    splashGeo.attributes.position.needsUpdate=true;
  }
  if(quality.record(frameDelta,quality.samples.length===119?chunkRenderer.bytes+voxelWorld.loadedChunkCount*16384:0)){
    applyGraphics();
  }
  const radius=Math.min(renderDistance,quality.limit);
  if(terrainStream.update(camera.position,radius)){fluids.pruneUnloaded();lighting.prune();}
  if(physicsTicks%3===0||!playing())lighting.update();
  chunkRenderer.updateAroundPlayer(camera.position,radius);
  const target=playing()&&!inventoryOpen?aimTarget():undefined;outline.visible=!!target;
  if(target)outline.position.copy(target.position);
  if(preferences.coordinates||preferences.fps){
    statsTime+=frameDelta;statsFrames++;
    if(statsTime>=.5){
      quickStats.textContent=[...(preferences.fps?["FPS "+Math.round(statsFrames/statsTime)]:[]),...(preferences.coordinates?["XYZ "+[camera.position.x,camera.position.y,camera.position.z].map(n=>n.toFixed(1)).join(" / ")]:[])].join("\n");
      statsTime=0;statsFrames=0;
    }
  }
  updatePerformance(frameDelta);
  renderer.render(scene,renderCamera);
}
const quickStats=document.querySelector<HTMLElement>("#quick-stats")!;
let statsTime=0,statsFrames=0;
function applyGraphics(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)*preferences.resolution/100*quality.scale);
  renderer.shadowMap.enabled=preferences.shadows&&quality.scale>.7;
}
function applyPreferences(p:Preferences){
  preferences={...p};sprintLatched=false;crouchLatched=false;
  renderDistance=p.renderDistance;
  reducedMotion=p.reducedMotion||matchMedia("(prefers-reduced-motion: reduce)").matches;
  camera.fov=p.fov;camera.updateProjectionMatrix();
  applyGraphics();chunkRenderer.setAmbientOcclusion(p.ambientOcclusion);
  audio.configure(p);
  const style=document.documentElement.style;
  for(const [key,value] of Object.entries({"aim-size":p.crosshairSize+"px","aim-thickness":p.crosshairThickness+"px","aim-color":p.crosshairColor,"aim-opacity":p.crosshairOpacity/100,"hud-opacity":p.hudOpacity/100,"ui-scale":p.uiScale/100,"hotbar-scale":p.hotbarScale/100,"text-scale":p.largeText?1.2:1}))style.setProperty("--"+key,String(value));
  crosshair.dataset.shape=p.crosshairShape;
  selectedName.hidden=!p.blockName;quickStats.hidden=!(p.coordinates||p.fps);
  document.body.classList.toggle("settings-large",p.largeText);
  document.body.classList.toggle("settings-contrast",p.highContrast);
  document.body.classList.toggle("settings-reduced",reducedMotion);
  for(const el of document.querySelectorAll<HTMLElement>(".block-menu [title],.block-menu [data-tooltip]")){
    el.dataset.tooltip??=el.title;el.title=p.tooltips?el.dataset.tooltip:"";
  }
}
const settingsPanel=mountSettings(()=>({...preferences,renderDistance}),p=>{
  applyPreferences(p);return savePreferences({setItem:(k,v)=>localStorage.setItem(k,v)},p);
},p=>{void audio.preview(p).catch(()=>showToast("Audio unavailable"));});
mountMenu({openSettings:settingsPanel.open});
document.querySelector("#pause-settings")!.addEventListener("click",settingsPanel.open);
for(const event of ["focus","blur","visibilitychange"]) {
  (event==="visibilitychange"?document:window).addEventListener(event,()=>audio.refreshVolume());
}
applyPreferences(preferences);
updateMode();
animate();
window.addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);applyGraphics();
});
