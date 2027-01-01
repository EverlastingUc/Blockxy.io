/** Stable action identifiers are the canonical codes consumed by the game. */
export const keyDefaults = {
  KeyW:"KeyW",KeyS:"KeyS",KeyA:"KeyA",KeyD:"KeyD",Space:"Space",
  ControlLeft:"ControlLeft",ShiftLeft:"ShiftLeft",KeyC:"KeyC",KeyQ:"KeyQ",KeyR:"KeyR",
  KeyE:"KeyE",KeyF:"KeyF",KeyV:"KeyV",KeyG:"KeyG",F3:"F3",
  Digit1:"Digit1",Digit2:"Digit2",Digit3:"Digit3",Digit4:"Digit4",Digit5:"Digit5",
  Digit6:"Digit6",Digit7:"Digit7",Digit8:"Digit8",Digit9:"Digit9",
  Zoom:"KeyU",Save:"Ctrl+KeyS",Load:"Ctrl+KeyL",Break:"Mouse0",Place:"Mouse2",
} as const;
export type Action = keyof typeof keyDefaults;
export type Bindings = Record<Action,string>;
export const actionLabels:Record<Action,string> = {
  KeyW:"Move forward",KeyS:"Move backward",KeyA:"Move left",KeyD:"Move right",
  Space:"Jump / fly up",ControlLeft:"Sprint",ShiftLeft:"Crouch / fly down",KeyC:"Crawl",
  KeyQ:"Slide",KeyR:"Glide",KeyE:"Inventory",KeyF:"Rotate block",KeyV:"Camera",KeyG:"Switch mode",
  F3:"Diagnostics",Digit1:"Slot 1",Digit2:"Slot 2",Digit3:"Slot 3",Digit4:"Slot 4",Digit5:"Slot 5",
  Digit6:"Slot 6",Digit7:"Slot 7",Digit8:"Slot 8",Digit9:"Slot 9",Zoom:"Super Zoom (hold)",Save:"Save world",Load:"Load world",
  Break:"Break block",Place:"Place block",
};
const reserved=new Set(["Escape","KeyB","KeyH","KeyJ","KeyM","KeyP","KeyT","KeyX","BracketLeft","BracketRight","KeyZ","KeyY","KeyI"]);
export const canonicalKey=(code:string)=>code==="ControlRight"?"ControlLeft":code==="ShiftRight"?"ShiftLeft":code==="AltRight"?"AltLeft":code;
export function bindingAllowed(action:Action,value:unknown):value is string{
  if(typeof value!=="string")return false;
  if(action==="Break"||action==="Place")return /^Mouse[012]$/.test(value);
  if(action==="Save"||action==="Load")return /^Ctrl\+Key[A-Z]$/.test(value)&&!["Ctrl+KeyZ","Ctrl+KeyY"].includes(value);
  return !reserved.has(value)&&/^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|ShiftLeft|ControlLeft|AltLeft|Tab|Enter|Backspace|F[1-9]|F1[0-2])$/.test(value)&&!["Tab","Enter","Backspace","AltLeft","F1","F5","F11","F12"].includes(value);
}
export function changeBinding(bindings:Bindings,action:Action,value:string):Bindings|undefined{
  if(!bindingAllowed(action,value)||Object.entries(bindings).some(([a,v])=>a!==action&&v===value))return;
  return {...bindings,[action]:value};
}
export function validateBindings(value:unknown):Bindings{
  const result:Bindings={...keyDefaults};
  if(!value||typeof value!=="object")return result;
  const raw=value as Record<string,unknown>;
  // Validate the entire map atomically to preserve valid swaps across reloads.
  const candidate={...result};
  for(const action of Object.keys(keyDefaults) as Action[])if(bindingAllowed(action,raw[action]))candidate[action]=raw[action] as string;
  return new Set(Object.values(candidate)).size===Object.keys(candidate).length?candidate:result;
}
export function resolveKey(bindings:Bindings,code:string,ctrl=false):string{
  code=canonicalKey(code);
  if(ctrl){const shortcut=Object.entries(bindings).find(([,v])=>v==="Ctrl+"+code);if(shortcut)return shortcut[0];}
  return Object.entries(bindings).find(([,v])=>v===code)?.[0]??(reserved.has(code)?code:"");
}
export function bindingLabel(value:string){
  return value.replace(/Key/g,"").replace(/Digit/g,"").replace("ControlLeft","Ctrl").replace("ShiftLeft","Shift").replace("Mouse0","Left click").replace("Mouse1","Middle click").replace("Mouse2","Right click");
}
