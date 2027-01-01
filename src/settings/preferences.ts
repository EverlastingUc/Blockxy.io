import {validateKeyboardLayout,validateTrailOptions,trailModes,trailShapes,clickEffects,paintTools,type KeyboardLayout,type TrailOptions} from "./toolkit-options";
import {validateCursor,validateBlockAtlas} from "./texture-custom";
import {TOOL_IDS,validateToolkitOrder,type ToolId} from "./toolkit-model";
import {padDefaults,validatePad,type PadBindings} from "./gamepad";
import {keyDefaults,validateBindings,type Bindings} from "./input";
import {defaultProfiles,validateProfiles,type HudProfile} from "./hud-layout";
export const SETTINGS_KEY = "blockxy.settings.v1";
export const scalarDefaults = {
  renderDistance: 4, resolution: 100, shadows: true, particles: true, ambientOcclusion: true,
  master: 100, effects: 100, footsteps: 100, breaking: 100, placement: 100, water: 100,
  muted: false, muteUnfocused: false,
  fov: 75, sensitivity: 80, horizontal: 100, vertical: 100, invertY: false, bobbing: true, shake: true,
  uiScale: 100, crosshairSize: 18, crosshairThickness: 2, crosshairColor: "#ffffff",
  crosshairOpacity: 100, crosshairShape: "cross", hotbarScale: 100, coordinates: false, fps: false, ping:false, cps:false, theme:"light", allowFriendRequests:true,
  blockName: true, tooltips: true, hudOpacity: 100, menuMotion: true, menuScene: true,
  antialias:false, waterOpacity:72, shadowResolution: 2048, shadowDistance: 32, textureFiltering:"pixel", lightingQuality:100, waterQuality:"reflective", particleDensity:100, fogDistance:115,
  fpsLimit:60, backgroundFps:15, adaptiveGraphics:true, lowMemory:false, chunkBudget:4, meshDetail:3, diagnostics:false,
  touchSensitivity:80,touchHorizontal:100,touchVertical:100,controllerSensitivity:100,controllerHorizontal:100,controllerVertical:100,joystickMode:"fixed",joystickSprint:85,autoSprint:false,tapBreak:false,
  defaultSeed:"",defaultMode:"creative",autosave:30, chunkBorders:false, collisionBoxes:false, lightingDebug:false, physicsDebug:false, frameGraph:false,
  cameraView:"first",cameraDistance:4,cameraSmoothing:18,cameraTransition:true,sprintFov:6,
  padDeadzone:15,padCurve:100,padThreshold:55,padInvertX:false,padInvertY:false,padVibration:false, padMenu:true,
  memoryBudget:96, adaptiveTarget:60, autoRecovery:true, colorPalette:"normal", visualSound:false, flashReduction:false, textScale:100,
  enhancerEnabled:false,enhancerBrightness:100,enhancerContrast:100,enhancerSaturation:100,enhancerHue:0,enhancerSepia:0,enhancerInvert:0,enhancerBlur:0,
  trailEnabled:false,trailColor:"#38c9ee",trailSize:8,trailLength:24,keyboardEnabled:false,keyboardScale:100,keyboardTheme:"glass",texturePack:"classic",cursorHotspot:"top-left",cursorAsAim:false,zoomFov:25,
  paintTool:"brush",paintGradient:false,paintGradientStart:"#1f789a",paintJpegQuality:92,paintColor:"#1f789a",paintSize:6,paintOpacity:100,paintBrush:"solid",paintBackground:"#ffffff",paintGrid:false,paintGradientColor:"#ff66aa",
  keyboardSound:false,keyboardVolume:50,keyboardSoundType:"mechanical",trailMode:"fade",trailShape:"circle",trailFade:95,trailGlow:false,trailRainbow:false,trailGradient:false,trailGradientStart:"#38c9ee",trailGradientEnd:"#f068d0",trailEmoji:false,trailClick:false,trailEffect:"ripple",trailEffectSize:80,trailEffectDuration:600,noteFontSize:14,noteColor:"#24435a",noteTheme:"light",noteAutosave:true,keyboardOpacity:90,keyboardPosition:"bottom-left",
  reducedMotion: false, highContrast: false, largeText: false, sprintToggle: false, crouchToggle: false,
};
export type CorePreferences = typeof scalarDefaults & {toolkitOrder:ToolId[];keyboardLayout:KeyboardLayout;trailOptions:TrailOptions;cursorImage:string;blockAtlas:string;bindings:Bindings;padBindings:PadBindings;hudProfiles:HudProfile[];hudActive:number;hudDevices:{portrait:number;landscape:number;tablet:number};sensitivityProfiles:{name:string;values:number[]}[]};
export type WorldPreference={seed:string;mode:"creative"|"survival";autosave:number;distance:number};
export type Preferences=CorePreferences & {settingsProfiles:{name:string;values:CorePreferences}[];worldPreferences:WorldPreference[]};
export const defaults:Preferences={...scalarDefaults,toolkitOrder:[...TOOL_IDS],keyboardLayout:validateKeyboardLayout(null),trailOptions:validateTrailOptions(null),cursorImage:"",blockAtlas:"",bindings:{...keyDefaults},hudProfiles:defaultProfiles(),hudActive:0,sensitivityProfiles:[],padBindings:{...padDefaults},hudDevices:{portrait:-1,landscape:-1,tablet:-1},settingsProfiles:[],worldPreferences:[]};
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
    {key:"fps",label:"Show FPS",description:"Show frame rate."},
    {key:"ping",label:"Show ping",description:"Show multiplayer room acknowledgement latency. Solo is offline."},
    {key:"cps",label:"Show CPS",description:"Show gameplay clicks in the last second."},
    {key:"theme",label:"Theme",description:"Light or dark interface.",choices:["light","dark"]},
    {key:"blockName",label:"Selected block name",description:"Show the equipped block above the hotbar."},
    {key:"tooltips",label:"Tooltips",description:"Display control hints for labeled menu buttons."},
    {key:"menuMotion",label:"Menu animations",description:"Animate the menu entrance and decorative cloud and daylight effects."},
    {key:"menuScene",label:"3D menu scenery",description:"Render the decorative voxel island using the game renderer. Low memory uses the static background."},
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
categories.push({name:"Social",fields:[{key:"allowFriendRequests",label:"Let players send me friend requests",description:"Allow new incoming requests. Existing friends are unchanged."}]});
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
categories.find(c=>c.name==="Camera")!.fields.push(
  {key:"cameraView",label:"Default camera",description:"First or third person view.",choices:["first","third"]},
  {key:"cameraDistance",label:"Third-person distance",description:"Camera arm length before obstruction checks.",min:1,max:8,step:1},
  {key:"cameraSmoothing",label:"Camera response",description:"Vertical position response rate; 0 disables smoothing.",min:0,max:30},
  {key:"cameraTransition",label:"Smooth camera transition",description:"Ease between camera modes and out of obstructions."},
  {key:"sprintFov",label:"Sprint FOV effect",description:"Extra field of view while sprinting.",min:0,max:15},
);
categories.find(c=>c.name==="Performance")!.fields.push(
  {key:"memoryBudget",label:"Mesh and chunk budget (MiB)",description:"Estimated engine buffer threshold, not total browser memory.",numbers:[32,48,64,96,128,192]},
  {key:"adaptiveTarget",label:"Adaptive target FPS",description:"Quality policy target, constrained by the frame cap.",numbers:[30,60,90,120]},
  {key:"autoRecovery",label:"WebGL recovery",description:"Resume with conservative quality after a restored graphics context."},
);
categories.find(c=>c.name==="Accessibility")!.fields.push(
  {key:"colorPalette",label:"HUD color palette",description:"Alternative HUD accents with text labels.",choices:["normal","deuteranopia","protanopia","tritanopia"]},
  {key:"visualSound",label:"Visual sound cues",description:"Display nearby gameplay sound category and direction."},
  {key:"flashReduction",label:"Reduce sudden light changes",description:"Limit bright fire lighting and smooth light intensity changes."},
  {key:"textScale",label:"Text size",description:"Scale accessible menu and HUD text.",min:85,max:150,step:5},
);
categories.push({name:"Controller",fields:[
  {key:"padDeadzone",label:"Stick deadzone",description:"Ignore low stick deflection (%).",min:0,max:40},
  {key:"padCurve",label:"Stick response curve",description:"100 = linear; higher values soften small movements.",min:50,max:250,step:10},
  {key:"padThreshold",label:"Trigger threshold",description:"Analog button activation percentage.",min:10,max:95,step:5},
  {key:"padInvertX",label:"Invert controller horizontal",description:"Reverse right-stick horizontal direction."},
  {key:"padInvertY",label:"Invert controller vertical",description:"Reverse right-stick vertical direction."},
  {key:"padVibration",label:"Controller vibration",description:"Vibrate on impact if the browser and controller support it."},
  {key:"padMenu",label:"Controller menu navigation",description:"Use D-pad or left stick to move focus. Jump mapping activates; crouch/down mapping goes back."},
]},{name:"Profiles",fields:[]});
categories.push({name:"Toolkit",fields:[
    {key:"paintColor",label:"Default brush color",description:"Initial brush color."},
    {key:"paintSize",label:"Default brush size",description:"Brush diameter in pixels.",min:1,max:100},
    {key:"paintOpacity",label:"Brush opacity",description:"Default opacity (%)",min:0,max:100},
    {key:"paintBrush",label:"Brush style",description:"Solid, glow, calligraphy or gradient.",choices:["solid","spray","glow","calligraphy","gradient"]},
    {key:"paintTool",label:"Default drawing tool",description:"Tool selected on opening Paint.",choices:paintTools},
    {key:"paintGradient",label:"Enable gradient",description:"Blend two independent colors."},
    {key:"paintGradientStart",label:"Gradient start color",description:"First gradient color."},
    {key:"paintJpegQuality",label:"JPG export quality",description:"Image export quality (%)",min:10,max:100},
    {key:"paintGradientColor",label:"Gradient end color",description:"Second color for gradient strokes."},
    {key:"paintBackground",label:"Canvas background",description:"Drawing surface preview color."},
    {key:"paintGrid",label:"Show canvas grid",description:"Toggle the drawing guide."},
    {key:"noteFontSize",label:"Note font size",description:"Text size in pixels.",min:12,max:26},
    {key:"noteColor",label:"Note text color",description:"Text color on the note."},
    {key:"noteTheme",label:"Notepad theme",description:"Choose the writing surface.",choices:["light","dark","paper"]},
    {key:"noteAutosave",label:"Autosave notes",description:"Save typing on this device automatically."},
    {key:"keyboardEnabled",label:"Visual keyboard",description:"Show gameplay keys as they are pressed."},
    {key:"keyboardScale",label:"Keyboard size",description:"Overlay size (%)",min:60,max:130,step:5},
    {key:"keyboardTheme",label:"Keyboard theme",description:"Choose the keycap style",choices:["glass","dark","light","cyberpunk","voxel","retro","sunset","ocean","matrix"]},
    {key:"keyboardSound",label:"Key sound",description:"Play optional local feedback while gaming."},
    {key:"keyboardVolume",label:"Key sound volume",description:"Volume (%)",min:0,max:100},
    {key:"keyboardSoundType",label:"Key sound type",description:"Choose a synthesized key sound.",choices:["mechanical","soft","retro","voxel"]},
    {key:"keyboardOpacity",label:"Keyboard opacity",description:"Overlay opacity (%)",min:20,max:100},
    {key:"keyboardPosition",label:"Keyboard position",description:"Choose the HUD corner.",choices:["bottom-left","bottom-right","top-left","top-right"]},
  ]},
  {name:"Display Enhancer",fields:[
    {key:"enhancerEnabled",label:"Enable enhancer",description:"Apply filters to the game canvas only."},
    {key:"enhancerBrightness",label:"Brightness",description:"World brightness (%)",min:40,max:160},
    {key:"enhancerContrast",label:"Contrast",description:"World contrast (%)",min:50,max:160},
    {key:"enhancerSaturation",label:"Saturation",description:"World saturation (%)",min:0,max:180},
    {key:"enhancerHue",label:"Hue",description:"Rotate world colors (degrees)",min:0,max:360},
    {key:"enhancerSepia",label:"Sepia",description:"Warm color filter (%)",min:0,max:100},
    {key:"enhancerInvert",label:"Invert",description:"Invert canvas colors (%)",min:0,max:100},
    {key:"enhancerBlur",label:"Blur",description:"Soft focus (pixels)",min:0,max:4,step:0.5},
  ]},{name:"Mouse Trail",fields:[
    {key:"trailEnabled",label:"Enable trail",description:"Show a bounded cursor trail."},
    {key:"trailColor",label:"Trail color",description:"Choose the particle color."},
    {key:"trailSize",label:"Trail size",description:"Particle radius (pixels)",min:2,max:100},
    {key:"trailLength",label:"Trail length",description:"Maximum visible particles",min:5,max:100},
    {key:"trailMode",label:"Trail animation",description:"Particle motion style.",choices:trailModes},
    {key:"trailShape",label:"Particle shape",description:"Shape of each trail particle.",choices:trailShapes},
    {key:"trailFade",label:"Fade speed",description:"Opacity retained each frame (%).",min:85,max:99.5,step:.5},
    {key:"trailGlow",label:"Glow",description:"Soft particle glow."},
    {key:"trailRainbow",label:"Rainbow",description:"Cycle through hues."},
    {key:"trailGradient",label:"Gradient",description:"Blend trail colors."},
    {key:"trailGradientStart",label:"Gradient start",description:"First trail color."},
    {key:"trailGradientEnd",label:"Gradient end",description:"Second trail color."},
    {key:"trailEmoji",label:"Emoji particles",description:"Use selected emoji instead of shapes."},
    {key:"trailClick",label:"Click effects",description:"Play a particle effect at the pointer."},
    {key:"trailEffect",label:"Click effect",description:"Choose an effect.",choices:[...clickEffects]},
    {key:"trailEffectSize",label:"Effect size",description:"Maximum radius (pixels).",min:30,max:200},
    {key:"trailEffectDuration",label:"Effect duration",description:"Milliseconds.",min:200,max:1500,step:50},
  ]},{name:"Texture Packs",fields:[
    {key:"texturePack",label:"Block textures",description:"Choose a built-in or imported block atlas.",choices:["classic","pastel","crisp","custom"]},
    {key:"cursorHotspot",label:"Cursor hotspot",description:"Where the pointer clicks.",choices:["top-left","center"]},
    {key:"cursorAsAim",label:"Use cursor as crosshair",description:"Use the imported cursor image as the aiming marker."},
  ]});
categories.find(c=>c.name==="PC Controls")!.fields.push({key:"zoomFov",label:"Super Zoom field of view",description:"Hold the assigned Super Zoom key in your own solo world.",min:15,max:45});
export const fields = categories.flatMap(c=>c.fields);
export const presets = {
  Low: {renderDistance:2,resolution:65,shadows:false,particles:false,ambientOcclusion:false,antialias:false,shadowResolution:512,shadowDistance:12,textureFiltering:"pixel",lightingQuality:100,waterQuality:"matte",waterOpacity:72,particleDensity:50,fogDistance:60},
  Medium: {renderDistance:4,resolution:100,shadows:true,particles:true,ambientOcclusion:true,antialias:false,shadowResolution:2048,shadowDistance:32,textureFiltering:"pixel",lightingQuality:100,waterQuality:"reflective",waterOpacity:72,particleDensity:100,fogDistance:115},
  High: {renderDistance:8,resolution:125,shadows:true,particles:true,ambientOcclusion:true,antialias:true,shadowResolution:2048,shadowDistance:48,textureFiltering:"pixel",lightingQuality:100,waterQuality:"reflective",waterOpacity:72,particleDensity:100,fogDistance:180},
};
export function presetName(p: Preferences): string {
  return Object.entries(presets).find(([,values])=>Object.entries(values).every(([key,value])=>p[key as PreferenceKey]===value))?.[0]??"Custom";
}
export function validateCore(value:unknown):CorePreferences{
  const p:CorePreferences={...scalarDefaults,toolkitOrder:[...TOOL_IDS],keyboardLayout:validateKeyboardLayout(null),trailOptions:validateTrailOptions(null),cursorImage:"",blockAtlas:"",bindings:{...keyDefaults},padBindings:{...padDefaults},hudProfiles:defaultProfiles(),hudActive:0,hudDevices:{portrait:-1,landscape:-1,tablet:-1},sensitivityProfiles:[]};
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
      (f.text || f.choices?.includes(v) || (["crosshairColor","trailColor","paintColor","paintGradientColor","paintBackground","noteColor","paintGradientStart","trailGradientStart","trailGradientEnd"].includes(f.key) && /^#[0-9a-f]{6}$/i.test(v)))) Object.assign(p,{[f.key]:f.text?v.slice(0,128):v});
  }
  p.cursorImage=validateCursor(input.cursorImage);p.blockAtlas=validateBlockAtlas(input.blockAtlas);if(p.texturePack==="custom"&&!p.blockAtlas)p.texturePack="classic";
  p.keyboardLayout=validateKeyboardLayout(input.keyboardLayout);p.trailOptions=validateTrailOptions(input.trailOptions);p.toolkitOrder=validateToolkitOrder(input.toolkitOrder);p.bindings=validateBindings(input.bindings);p.padBindings=validatePad(input.padBindings);
  p.hudProfiles=validateProfiles(input.hudProfiles);
  p.hudActive=typeof input.hudActive==="number"&&Number.isInteger(input.hudActive)?Math.max(0,Math.min(p.hudProfiles.length-1,input.hudActive)):0;
  const devices=input.hudDevices as Partial<CorePreferences["hudDevices"]>|undefined;
  for(const key of ["portrait","landscape","tablet"] as const){const n=devices?.[key];if(typeof n==="number"&&Number.isInteger(n)&&n>=-1&&n<p.hudProfiles.length)p.hudDevices[key]=n;}
  if(Array.isArray(input.sensitivityProfiles))p.sensitivityProfiles=input.sensitivityProfiles.slice(0,8).filter(v=>v&&typeof v.name==="string"&&Array.isArray(v.values)&&[6,9].includes(v.values.length)&&v.values.every((n:unknown)=>typeof n==="number"&&Number.isFinite(n))).map(v=>({name:v.name.slice(0,30),values:[...v.values.map((n:number)=>Math.min(200,Math.max(10,n))),...(v.values.length===6?[100,100,100]:[])]}));
  return p;
}
export function validate(value:unknown):Preferences{
  const p:Preferences={...validateCore(value),settingsProfiles:[],worldPreferences:[]};
  if(!value||typeof value!=="object")return p;
  const input=value as Record<string,unknown>;
  if(Array.isArray(input.settingsProfiles))p.settingsProfiles=input.settingsProfiles.slice(0,6).filter(v=>v&&typeof v.name==="string"&&v.values&&typeof v.values==="object").map(v=>({name:v.name.trim().slice(0,30)||"Profile",values:validateCore(v.values)}));
  if(Array.isArray(input.worldPreferences)){
    const seeds=new Set<string>();
    for(const v of input.worldPreferences.slice(0,32)){
      if(!v||typeof v.seed!=="string"||!v.seed||v.seed.length>128||seeds.has(v.seed)||!["creative","survival"].includes(v.mode))continue;
      if(typeof v.autosave!=="number"||!Number.isFinite(v.autosave)||typeof v.distance!=="number"||!Number.isFinite(v.distance))continue;
      seeds.add(v.seed);p.worldPreferences.push({seed:v.seed,mode:v.mode,autosave:Math.max(0,Math.min(300,Math.round(v.autosave/5)*5)),distance:Math.max(1,Math.min(12,Math.round(v.distance)))});
    }
  }
  return p;
}
export function profileForDevice(p:CorePreferences,width:number,height:number){
  const index=p.hudDevices[Math.min(width,height)>=600?"tablet":height>width?"portrait":"landscape"];
  return p.hudProfiles[index>=0?index:p.hudActive];
}
export function loadPreferences(storage: Pick<Storage,"getItem">): Preferences {
  try {
    const record=JSON.parse(storage.getItem(SETTINGS_KEY)??"null");
    return record?.version===1||record?.version===2 ? validate(record.preferences) : validate(null);
  } catch {return validate(null);}
}
export function savePreferences(storage: Pick<Storage,"setItem">, p: Preferences): boolean {
  try {storage.setItem(SETTINGS_KEY,JSON.stringify({version:2,preferences:validate(p)}));return true;}
  catch {return false;}
}

export function exportPreferences(p:Preferences){return JSON.stringify({format:"blockxy-settings",version:2,preferences:validate(p)},null,2);}
export function importPreferences(text:string):Preferences{
  if(text.length>2500000)throw Error("Settings file is too large");
  const value=JSON.parse(text);
  if(value?.format!=="blockxy-settings"||![1,2].includes(value.version)||!value.preferences||typeof value.preferences!=="object"||Array.isArray(value.preferences))throw Error("Unsupported settings file");
  return validate(value.preferences);
}
