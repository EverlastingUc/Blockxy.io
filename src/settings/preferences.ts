import {keyDefaults,validateBindings,type Bindings} from "./input";
import {defaultProfiles,validateProfiles,type HudProfile} from "./hud-layout";
export const SETTINGS_KEY = "blockxy.settings.v1";
export const scalarDefaults = {
  renderDistance: 4, resolution: 100, shadows: true, particles: true, ambientOcclusion: true,
  master: 100, effects: 100, footsteps: 100, breaking: 100, placement: 100, water: 100,
  muted: false, muteUnfocused: false,
  fov: 75, sensitivity: 80, horizontal: 100, vertical: 100, invertY: false, bobbing: true, shake: true,
  uiScale: 100, crosshairSize: 18, crosshairThickness: 2, crosshairColor: "#ffffff",
  crosshairOpacity: 100, crosshairShape: "cross", hotbarScale: 100, coordinates: false, fps: false,
  blockName: true, tooltips: true, hudOpacity: 100,
  antialias:false, waterOpacity:72, shadowResolution: 2048, shadowDistance: 32, textureFiltering:"pixel", lightingQuality:100, waterQuality:"reflective", particleDensity:100, fogDistance:115,
  fpsLimit:60, backgroundFps:15, adaptiveGraphics:true, lowMemory:false, chunkBudget:4, meshDetail:3, diagnostics:false,
  touchSensitivity:80,touchHorizontal:100,touchVertical:100,controllerSensitivity:100,controllerHorizontal:100,controllerVertical:100,joystickMode:"fixed",joystickSprint:85,autoSprint:false,tapBreak:false,
  defaultSeed:"",defaultMode:"creative",autosave:30, chunkBorders:false, collisionBoxes:false, lightingDebug:false, physicsDebug:false, frameGraph:false,
  reducedMotion: false, highContrast: false, largeText: false, sprintToggle: false, crouchToggle: false,
};
export type Preferences = typeof scalarDefaults & {bindings:Bindings;hudProfiles:HudProfile[];hudActive:number;sensitivityProfiles:{name:string;values:number[]}[]};
export const defaults:Preferences={...scalarDefaults,bindings:{...keyDefaults},hudProfiles:defaultProfiles(),hudActive:0,sensitivityProfiles:[]};
export type PreferenceKey = keyof typeof scalarDefaults;
export type Field = {
  key: PreferenceKey; label: string; description: string;
  min?: number; max?: number; step?: number; choices?: string[]; text?:boolean; numbers?:number[];
};
export const categories: {name: string; fields: Field[]}[] = [
  {name:"Graphics",fields:[
    {key:"renderDistance",label:"Render distance",description:"Number of chunks around the player (adaptive ceiling still applies).",min:1,max:12},
    {key:"resolution",label:"Resolution scale",description:"Maximum internal rendering resolution (%).",min:50,max:150,step:5},
    {key:"shadows",label:"Shadows",description:"Render directional light shadows."},
    {key:"particles",label:"Particles",description:"Weather, smoke and splash particles."},
    {key:"ambientOcclusion",label:"Ambient occlusion",description:"Corner shading on nearby voxel faces."},
  ]},
  {name:"Audio",fields:[
    {key:"master",label:"Master volume",description:"Overall sound level.",min:0,max:100},
    {key:"effects",label:"Sound effects",description:"All spatial sound effects.",min:0,max:100},
    ...(["footsteps","breaking","placement","water"] as const).map(key=>({key,label:{footsteps:"Footsteps",breaking:"Block breaking",placement:"Block placement",water:"Water sounds"}[key],description:"Volume for this sound category.",min:0,max:100})),
    {key:"muted",label:"Mute all",description:"Silence the game."},
    {key:"muteUnfocused",label:"Mute when unfocused",description:"Silence when the tab is hidden or window loses focus."},
  ]},
  {name:"Camera",fields:[
    {key:"fov",label:"Field of view",description:"Vertical field of view in degrees.",min:50,max:105},
    {key:"sensitivity",label:"Look sensitivity",description:"Overall mouse and touch look speed (%).",min:10,max:200},
    {key:"horizontal",label:"Horizontal sensitivity",description:"Left and right rotation multiplier (%).",min:25,max:200},
    {key:"vertical",label:"Vertical sensitivity",description:"Up and down rotation multiplier (%).",min:25,max:200},
    {key:"invertY",label:"Invert Y",description:"Reverse vertical look direction."},
    {key:"bobbing",label:"Camera bobbing",description:"Walking sway and step motion."},
    {key:"shake",label:"Camera shake",description:"Landing impact motion."},
  ]},
  {name:"Interface",fields:[
    {key:"uiScale",label:"UI scale",description:"Scale in-game HUD text and controls (%).",min:75,max:125,step:5},
    {key:"crosshairSize",label:"Crosshair size",description:"Crosshair diameter in pixels.",min:8,max:36},
    {key:"crosshairThickness",label:"Crosshair thickness",description:"Stroke width in pixels.",min:1,max:5},
    {key:"crosshairColor",label:"Crosshair color",description:"Choose a visible aiming color."},
    {key:"crosshairOpacity",label:"Crosshair opacity",description:"Aim marker opacity (%).",min:20,max:100},
    {key:"crosshairShape",label:"Crosshair shape",description:"Select the aiming marker.",choices:["cross","dot","ring"]},
    {key:"hotbarScale",label:"Hotbar scale",description:"Size of inventory shortcuts (%).",min:60,max:125,step:5},
    {key:"coordinates",label:"Coordinates",description:"Show player coordinates."},
    {key:"fps",label:"FPS counter",description:"Show frame rate."},
    {key:"blockName",label:"Selected block name",description:"Show the equipped block above the hotbar."},
    {key:"tooltips",label:"Tooltips",description:"Display control hints for labeled menu buttons."},
    {key:"hudOpacity",label:"HUD opacity",description:"Opacity of the gameplay HUD (%).",min:25,max:100},
  ]},
  {name:"Accessibility",fields:[
    {key:"reducedMotion",label:"Reduced motion",description:"Reduce camera effects and menu transitions."},
    {key:"highContrast",label:"High contrast",description:"Strengthen UI contrast and borders."},
    {key:"largeText",label:"Larger text",description:"Enlarge settings labels and gameplay text."},
    {key:"sprintToggle",label:"Toggle sprint",description:"Press Ctrl once to sprint and again to stop."},
    {key:"crouchToggle",label:"Toggle crouch",description:"In Survival, press Shift to switch crouch on or off."},
  ]},
];
categories[0].fields.push(
  {key:"antialias",label:"Anti-aliasing (FXAA)",description:"Smooth screen edges using a post-process pass; disabled in low memory mode."},
  {key:"waterOpacity",label:"Water opacity",description:"Adjust water surface opacity.",min:20,max:100},
  {key:"shadowResolution",label:"Shadow resolution",description:"Shadow map size.",numbers:[512,1024,2048]},
  {key:"shadowDistance",label:"Shadow distance",description:"Radius of directional shadow coverage.",min:8,max:64,step:4},
  {key:"textureFiltering",label:"Texture filtering",description:"Pixel sharpness or linear interpolation.",choices:["pixel","linear"]},
  {key:"lightingQuality",label:"Sunlight intensity",description:"Scale direct world lighting.",min:50,max:125,step:5},
  {key:"waterQuality",label:"Translucent reflections",description:"Reflective or matte translucent surfaces, including water and glass.",choices:["reflective","matte"]},
  {key:"particleDensity",label:"Particle density",description:"Percentage of weather and effect particles drawn.",min:10,max:100,step:10},
  {key:"fogDistance",label:"Fog distance",description:"Distance where fog fully fades terrain.",min:40,max:220,step:5},
);
categories.push({name:"Performance",fields:[
  {key:"fpsLimit",label:"FPS limit",description:"0 = unlimited.",numbers:[0,30,60,90,120,144]},
  {key:"backgroundFps",label:"Background FPS",description:"Limit when the document is hidden.",min:5,max:30},
  {key:"adaptiveGraphics",label:"Adaptive graphics",description:"Reduce resolution and distance during slow frames."},
  {key:"lowMemory",label:"Low memory mode",description:"Caps effective chunk radius at 2, reduces mesh detail and render resolution."},
  {key:"chunkBudget",label:"Chunk loading budget",description:"Maximum new terrain jobs per frame, subject to worker capacity.",min:1,max:6},
  {key:"meshDetail",label:"Mesh detail distance",description:"Radius of detailed corner shading in chunks.",min:0,max:6},
  {key:"diagnostics",label:"Performance overlay",description:"Show detailed frame, chunk and mesh estimates."},
]},{name:"PC Controls",fields:[]},{name:"Mobile Controls",fields:[
  {key:"touchSensitivity",label:"Touch look sensitivity",description:"Mobile swipe speed.",min:10,max:200},
  {key:"touchHorizontal",label:"Touch horizontal multiplier",description:"Horizontal look speed.",min:25,max:200},
  {key:"touchVertical",label:"Touch vertical multiplier",description:"Vertical look speed.",min:25,max:200},
  {key:"joystickMode",label:"Joystick mode",description:"Fixed center or floating center within movement area.",choices:["fixed","floating"]},
  {key:"autoSprint",label:"Auto sprint",description:"Sprint when joystick deflection crosses threshold."},
  {key:"joystickSprint",label:"Sprint threshold",description:"Joystick deflection percentage.",min:50,max:100},
  {key:"tapBreak",label:"Tap to break",description:"Keep mining after releasing the button until the target changes or breaks."},
]},{name:"Custom HUD",fields:[]},{name:"Sensitivity",fields:[
  {key:"controllerSensitivity",label:"Controller sensitivity",description:"Gamepad right-stick look speed.",min:10,max:200},
  {key:"controllerHorizontal",label:"Controller horizontal multiplier",description:"Right-stick horizontal look speed.",min:25,max:200},
  {key:"controllerVertical",label:"Controller vertical multiplier",description:"Right-stick vertical look speed.",min:25,max:200},
]},{name:"World",fields:[
  {key:"defaultSeed",label:"Default seed",description:"Used when opening a new world without a saved seed or URL seed.",text:true},
  {key:"defaultMode",label:"Default mode",description:"Starting mode for solo worlds.",choices:["creative","survival"]},
  {key:"autosave",label:"Autosave interval",description:"Seconds between saves (0 disables periodic saves).",min:0,max:300,step:5},
]},{name:"Advanced",fields:[
  {key:"chunkBorders",label:"Chunk borders",description:"Outline the current chunk bounds."},
  {key:"collisionBoxes",label:"Player collision box",description:"Display the local player collision bounds in third person."},
  {key:"lightingDebug",label:"Lighting diagnostics",description:"Show sampled light and sky cover at the targeted block."},
  {key:"physicsDebug",label:"Physics diagnostics",description:"Show player velocity, ground state and simulated body counts."},
  {key:"frameGraph",label:"Frame time graph",description:"Plot recent frame durations in the performance display."},
]});
export const fields = categories.flatMap(c=>c.fields);
export const presets = {
  Low: {renderDistance:2,resolution:65,shadows:false,particles:false,ambientOcclusion:false,antialias:false,shadowResolution:512,shadowDistance:12,textureFiltering:"pixel",lightingQuality:100,waterQuality:"matte",waterOpacity:72,particleDensity:50,fogDistance:60},
  Medium: {renderDistance:4,resolution:100,shadows:true,particles:true,ambientOcclusion:true,antialias:false,shadowResolution:2048,shadowDistance:32,textureFiltering:"pixel",lightingQuality:100,waterQuality:"reflective",waterOpacity:72,particleDensity:100,fogDistance:115},
  High: {renderDistance:8,resolution:125,shadows:true,particles:true,ambientOcclusion:true,antialias:true,shadowResolution:2048,shadowDistance:48,textureFiltering:"pixel",lightingQuality:100,waterQuality:"reflective",waterOpacity:72,particleDensity:100,fogDistance:180},
};
export function presetName(p: Preferences): string {
  return Object.entries(presets).find(([,values])=>Object.entries(values).every(([key,value])=>p[key as PreferenceKey]===value))?.[0]??"Custom";
}
export function validate(value: unknown): Preferences {
  const p:Preferences = {...defaults,bindings:{...keyDefaults},hudProfiles:defaultProfiles(),sensitivityProfiles:[]};
  if (!value || typeof value !== "object") return p;
  const input = value as Record<string,unknown>;
  for(const f of fields){
    const v=input[f.key], fallback=scalarDefaults[f.key];
    if(typeof fallback==="boolean" && typeof v==="boolean") Object.assign(p,{[f.key]:v});
    if(typeof fallback==="number" && typeof v==="number" && Number.isFinite(v)){
      const min=f.min??0,max=f.max??100,step=f.step??1;
      Object.assign(p,{[f.key]:f.numbers?f.numbers.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a):Math.min(max,Math.max(min,min+Math.round((v-min)/step)*step))});
    }
    if(typeof fallback==="string" && typeof v==="string" &&
      (f.text || f.choices?.includes(v) || (f.key==="crosshairColor" && /^#[0-9a-f]{6}$/i.test(v)))) Object.assign(p,{[f.key]:f.text?v.slice(0,128):v});
  }
  p.bindings=validateBindings(input.bindings);
  p.hudProfiles=validateProfiles(input.hudProfiles);
  p.hudActive=typeof input.hudActive==="number"&&Number.isInteger(input.hudActive)?Math.max(0,Math.min(p.hudProfiles.length-1,input.hudActive)):0;
  if(Array.isArray(input.sensitivityProfiles))p.sensitivityProfiles=input.sensitivityProfiles.slice(0,8).filter(v=>v&&typeof v.name==="string"&&Array.isArray(v.values)&&[6,9].includes(v.values.length)&&v.values.every((n:unknown)=>typeof n==="number"&&Number.isFinite(n))).map(v=>({name:v.name.slice(0,30),values:[...v.values.map((n:number)=>Math.min(200,Math.max(10,n))),...(v.values.length===6?[100,100,100]:[])]}));
  return p;
}
export function loadPreferences(storage: Pick<Storage,"getItem">): Preferences {
  try {
    const record=JSON.parse(storage.getItem(SETTINGS_KEY)??"null");
    return record?.version===1 ? validate(record.preferences) : {...defaults};
  } catch {return {...defaults};}
}
export function savePreferences(storage: Pick<Storage,"setItem">, p: Preferences): boolean {
  try {storage.setItem(SETTINGS_KEY,JSON.stringify({version:1,preferences:validate(p)}));return true;}
  catch {return false;}
}
