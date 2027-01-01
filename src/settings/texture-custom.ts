/** Local-only raster texture assets. Never accept SVG, markup or external URLs. */
export const CURSOR_SIZE=32;
export const BLOCK_ATLAS_SIZE=216;
const PNG_PREFIX="data:image/png;base64,";
export function validTextureData(value:unknown,size:number,maxLength:number):string{
  if(typeof value!=="string"||value.length>maxLength||!value.startsWith(PNG_PREFIX))return "";
  const encoded=value.slice(PNG_PREFIX.length);
  if(encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return "";
  try{
    const header=atob(encoded.slice(0,32));
    if(header.length!==24||header.slice(0,8)!=="\x89PNG\r\n\x1a\n"||header.slice(12,16)!=="IHDR")return "";
    const n=(offset:number)=>Array.from(header.slice(offset,offset+4)).reduce((a,b)=>a*256+b.charCodeAt(0),0);
    return n(16)===size&&n(20)===size?value:"";
  }catch{return "";}
}
export const validateCursor=(value:unknown)=>validTextureData(value,CURSOR_SIZE,12000);
export const validateBlockAtlas=(value:unknown)=>validTextureData(value,BLOCK_ATLAS_SIZE,270000);
export async function importRaster(file:File,kind:"cursor"|"blocks"):Promise<string>{
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>1024*1024)throw Error("Choose a PNG, JPEG or WebP image under 1 MB.");
  const bitmap=await createImageBitmap(file);
  try{
    if(bitmap.width>4096||bitmap.height>4096)throw Error("Image is too large.");
    const size=kind==="cursor"?CURSOR_SIZE:BLOCK_ATLAS_SIZE;
    if(kind==="blocks"&&(bitmap.width!==size||bitmap.height!==size))throw Error("Use the "+size+" × "+size+" Blockxy atlas template.");
    const canvas=document.createElement("canvas");canvas.width=canvas.height=size;
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image conversion unavailable.");
    const scale=Math.min(size/bitmap.width,size/bitmap.height),w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
    ctx.imageSmoothingEnabled=false;ctx.drawImage(bitmap,Math.floor((size-w)/2),Math.floor((size-h)/2),w,h);
    const result=kind==="cursor"?validateCursor(canvas.toDataURL("image/png")):validateBlockAtlas(canvas.toDataURL("image/png"));
    if(!result)throw Error("Converted image exceeds the supported size.");
    return result;
  }finally{bitmap.close();}
}
export function applyCursorImage(data:string,hotspot:string,aim:boolean){
  const cursor=validateCursor(data),style=document.documentElement.style;
  if(cursor){style.setProperty("--custom-cursor",'url("'+cursor+'") '+(hotspot==="center"?"16 16":"0 0"));style.setProperty("--custom-aim",'url("'+cursor+'")');}
  else{style.removeProperty("--custom-cursor");style.removeProperty("--custom-aim");}
  document.body.toggleAttribute("data-custom-cursor",!!cursor);
  document.body.toggleAttribute("data-custom-aim",!!cursor&&aim);
}
