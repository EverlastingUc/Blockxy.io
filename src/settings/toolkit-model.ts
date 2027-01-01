export const TOOL_IDS=["display","stopwatch","trail","textures","keyboard","notepad","paint","keybinds"] as const;
export type ToolId=typeof TOOL_IDS[number];
export const TOOL_LABELS:Record<ToolId,string>={display:"Display Enhancer",stopwatch:"Stopwatch",trail:"Mouse Trail",textures:"Texture Packs",keyboard:"Keyboard",notepad:"Notepad",paint:"Paint",keybinds:"Keybinds"};
export const TOOL_ICONS:Record<ToolId,string>={display:"☀",stopwatch:"◴",trail:"✦",textures:"▦",keyboard:"⌨",notepad:"▤",paint:"✎",keybinds:"⚙"};
export function validateToolkitOrder(input:unknown):ToolId[]{
  const out:ToolId[]=[];
  if(Array.isArray(input))for(const id of input)if((TOOL_IDS as readonly string[]).includes(id)&&!out.includes(id))out.push(id as ToolId);
  return [...out,...TOOL_IDS.filter(id=>!out.includes(id))];
}
export function swapTool(order:readonly ToolId[],a:number,b:number):ToolId[]{
  const out=validateToolkitOrder(order);
  if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a<out.length&&b<out.length)[out[a],out[b]]=[out[b],out[a]];
  return out;
}
export function formatStopwatch(ms:number){const n=Math.max(0,Math.floor(ms/10));return [Math.floor(n/6000),Math.floor(n/100)%60,n%100].map(v=>String(v).padStart(2,"0")).join(":");}
