export const SETTINGS_KEY = "blockxy.settings.v1";
export const defaults = {
  renderDistance: 4, resolution: 100, shadows: true, particles: true, ambientOcclusion: true,
  master: 100, effects: 100, footsteps: 100, breaking: 100, placement: 100, water: 100,
  muted: false, muteUnfocused: false,
  fov: 75, sensitivity: 80, horizontal: 100, vertical: 100, invertY: false, bobbing: true, shake: true,
  uiScale: 100, crosshairSize: 18, crosshairThickness: 2, crosshairColor: "#ffffff",
  crosshairOpacity: 100, crosshairShape: "cross", hotbarScale: 100, coordinates: false, fps: false,
  blockName: true, tooltips: true, hudOpacity: 100,
  reducedMotion: false, highContrast: false, largeText: false, sprintToggle: false, crouchToggle: false,
};
export type Preferences = typeof defaults;
export type PreferenceKey = keyof Preferences;
export type Field = {
  key: PreferenceKey; label: string; description: string;
  min?: number; max?: number; step?: number; choices?: string[];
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
export const fields = categories.flatMap(c=>c.fields);
export const presets = {
  Low: {renderDistance:2,resolution:65,shadows:false,particles:false,ambientOcclusion:false},
  Medium: {renderDistance:4,resolution:100,shadows:true,particles:true,ambientOcclusion:true},
  High: {renderDistance:8,resolution:125,shadows:true,particles:true,ambientOcclusion:true},
};
export function presetName(p: Preferences): string {
  return Object.entries(presets).find(([,values])=>Object.entries(values).every(([key,value])=>p[key as PreferenceKey]===value))?.[0]??"Custom";
}
export function validate(value: unknown): Preferences {
  const p = {...defaults};
  if (!value || typeof value !== "object") return p;
  const input = value as Record<string,unknown>;
  for(const f of fields){
    const v=input[f.key], fallback=defaults[f.key];
    if(typeof fallback==="boolean" && typeof v==="boolean") Object.assign(p,{[f.key]:v});
    if(typeof fallback==="number" && typeof v==="number" && Number.isFinite(v)){
      const min=f.min??0,max=f.max??100,step=f.step??1;
      Object.assign(p,{[f.key]:Math.min(max,Math.max(min,min+Math.round((v-min)/step)*step))});
    }
    if(typeof fallback==="string" && typeof v==="string" &&
      (f.choices?.includes(v) || (f.key==="crosshairColor" && /^#[0-9a-f]{6}$/i.test(v)))) Object.assign(p,{[f.key]:v});
  }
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
