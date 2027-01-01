/** Shared bounded preferences for the optional toolkit. */
export const visualKeys=[...Array.from({length:10},(_,i)=>"Digit"+((i+1)%10)),...Array.from("QWERTYUIOPASDFGHJKLZXCVBNM",c=>"Key"+c),"Space","ShiftLeft","ControlLeft","AltLeft","Tab","Enter","Backspace","Mouse0","Mouse1","Mouse2","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","F3"];
export const defaultVisualKeys=["KeyW","KeyA","KeyS","KeyD","Space","ShiftLeft","ControlLeft","Mouse0","Mouse2"];
export type KeyPosition={x:number;y:number};
export type KeyboardLayout={keys:string[];positions:Record<string,KeyPosition>};
export function validateKeyboardLayout(value:unknown):KeyboardLayout{
 const v=value&&typeof value==="object"?value as Partial<KeyboardLayout>:{};
 const keys=Array.isArray(v.keys)?visualKeys.filter(k=>v.keys!.includes(k)):[...defaultVisualKeys];
 const positions:Record<string,KeyPosition>={};
 for(const k of visualKeys){const p=v.positions?.[k];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))positions[k]={x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))};}
 return {keys,positions};
}
export const trailModes=["fade","trail","sparkle","ribbon","pulse","swirl"];
export const trailShapes=["circle","square","triangle","star","heart","diamond","hexagon","cross"];
export const clickEffects=["ripple","blast","shockwave","orbital","confetti"] as const;
export type ClickEffect=typeof clickEffects[number];
export type EffectColor={color:string;gradient:boolean;start:string;end:string};
export type TrailOptions={emojis:string[];colors:Record<ClickEffect,EffectColor>};
export const defaultEmojis=["✨","💫","🌟","🔥","💎","😎","🤩","💀","🦋","🌈"];
const colors=["#38c9ee","#f068d0","#f9e568","#5eed9a","#ff7766"];
export const validColor=(v:unknown,fallback:string)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
export function validateTrailOptions(value:unknown):TrailOptions{
 const v=value&&typeof value==="object"?value as Partial<TrailOptions>:{};
 const emojis=Array.isArray(v.emojis)?[...new Set(v.emojis.filter(e=>typeof e==="string"&&e.length<=32&&/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\p{Emoji_Modifier}/u.test(e)))].slice(0,15):[...defaultEmojis];
 const result={} as TrailOptions["colors"];
 clickEffects.forEach((k,i)=>{const c=v.colors?.[k],fallback=colors[i];result[k]={color:validColor(c?.color,fallback),gradient:c?.gradient===true,start:validColor(c?.start,fallback),end:validColor(c?.end,"#ffffff")};});
 return {emojis:emojis.length?emojis:["✨"],colors:result};
}
export const paintTools=["brush","eraser","line","rectangle","square","circle","triangle","pentagon","hexagon","eyedropper"];
/** Raster-only data; never use arbitrary HTML, URLs, SVG, or script imports. */
export const rasterData=(v:unknown,max=2000000):v is string=>typeof v==="string"&&v.length<=max&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
export async function localRaster(file:File,maxSide=800):Promise<string>{
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>4*1024*1024)throw Error("Choose PNG, JPEG or WebP under 4 MB.");
 const bitmap=await createImageBitmap(file);
 try{if(bitmap.width>4096||bitmap.height>4096)throw Error("Image dimensions exceed 4096 pixels.");
 const c=document.createElement("canvas"),scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=c.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");ctx.drawImage(bitmap,0,0,c.width,c.height);return c.toDataURL("image/webp",.86);
 }finally{bitmap.close();}
}
