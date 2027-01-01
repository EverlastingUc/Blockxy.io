import type {Preferences} from "./preferences";
import {paintTools,localRaster,rasterData,validColor} from "./toolkit-options";
import {el,btn,field,choice,control,download,movable} from "./toolkit-ui";
const W=960,H=540,KEY="blockxy.toolkit.paint.v2";
type Point={x:number;y:number};
type Project={format:"blockxy-paint";version:1;drawing:string;image:string;position:Point;size:Point};
let drawingCanvas:HTMLCanvasElement|undefined,reference:string="",imageBitmap:HTMLImageElement|undefined,position:Point={x:0,y:0},imageSize:Point={x:0,y:0};
let history:string[]=[],redo:string[]=[];
const clamp=(v:unknown,max:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,Math.min(max,v)):0;
export function validatePaintProject(v:unknown):Project{
 const p=v as Partial<Project>|undefined;
 if(p?.format!=="blockxy-paint"||p.version!==1||!rasterData(p.drawing,4000000)||!(p.image===""||rasterData(p.image,2000000)))throw Error("Invalid drawing project.");
 return {format:"blockxy-paint",version:1,drawing:p.drawing,image:p.image,position:{x:clamp(p.position?.x,W),y:clamp(p.position?.y,H)},size:{x:clamp(p.size?.x,W),y:clamp(p.size?.y,H)}};
}
const image=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.onload=()=>i.naturalWidth<=4096&&i.naturalHeight<=4096?resolve(i):reject(Error("Image too large."));i.onerror=()=>reject(Error("Invalid image."));i.src=src;});
export function renderPaint(root:HTMLElement,p:Preferences){
 if(!drawingCanvas){drawingCanvas=el("canvas");drawingCanvas.width=W;drawingCanvas.height=H;}
 const canvas=drawingCanvas,ctx=canvas.getContext("2d");if(!ctx){root.append(el("p","Canvas unavailable."));return;}
 const stage=el("div");stage.className="paint-stage";stage.style.backgroundColor=p.paintBackground;stage.classList.toggle("paint-grid",p.paintGrid);
 const ref=el("canvas");ref.width=W;ref.height=H;ref.className="paint-reference";const rc=ref.getContext("2d")!;canvas.className="toolkit-paint";canvas.setAttribute("aria-label","Drawing canvas");stage.append(ref,canvas);
 const controls=el("div");controls.className="paint-toolbar";const handle=el("div","Paint controls");handle.className="toolkit-panel-title";controls.append(handle);movable(controls,handle);
 const status=el("p");status.setAttribute("role","status");const tool=choice(paintTools,p.paintTool),brush=choice(["solid","spray","glow","calligraphy"],p.paintBrush==="gradient"?"solid":p.paintBrush),color=control("color",p.paintColor),startColor=control("color",p.paintGradientStart),endColor=control("color",p.paintGradientColor),size=control("range",String(p.paintSize),1,100),opacity=control("range",String(p.paintOpacity),0,100),quality=control("range",String(p.paintJpegQuality),10,100),gradient=control("checkbox",""),enabled=control("checkbox",""),dragImage=control("checkbox",""),showBackground=control("checkbox","");gradient.checked=p.paintGradient||p.paintBrush==="gradient";enabled.checked=true;showBackground.onchange=()=>stage.style.backgroundColor=showBackground.checked?p.paintBackground:"transparent";stage.style.backgroundColor="transparent";
 let down=false,first:Point={x:0,y:0},last=first,preview:ImageData|undefined,dragStart=position,busy=false;
 const renderRef=()=>{rc.clearRect(0,0,W,H);if(imageBitmap)rc.drawImage(imageBitmap,position.x,position.y,imageSize.x,imageSize.y);};renderRef();
 const record=()=>{history.push(canvas.toDataURL());while(history.length>30||history.reduce((a,b)=>a+b.length,0)>10000000)history.shift();redo=[];};
 const restore=async(data:string)=>{const i=await image(data);ctx.clearRect(0,0,W,H);ctx.drawImage(i,0,0,W,H);};
 const undo=async()=>{if(busy||!history.length)return;busy=true;try{redo.push(canvas.toDataURL());await restore(history.pop()!);}catch{status.textContent="Undo failed.";}finally{busy=false;}};
 const redoDraw=async()=>{if(busy||!redo.length)return;busy=true;try{history.push(canvas.toDataURL());await restore(redo.pop()!);}catch{status.textContent="Redo failed.";}finally{busy=false;}};
 const pointer=(e:PointerEvent):Point=>{const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)*W/r.width,W),y:clamp((e.clientY-r.top)*H/r.height,H)};};
 const stroke=(a:Point,b:Point)=>{const t=tool.value,s=Number(size.value);ctx.save();ctx.globalAlpha=t==="eraser"?1:Number(opacity.value)/100;ctx.globalCompositeOperation=t==="eraser"?"destination-out":"source-over";ctx.lineWidth=s;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle=ctx.fillStyle=validColor(color.value,"#000000");
 if(gradient.checked&&t!=="eraser"){const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,startColor.value);g.addColorStop(1,endColor.value);ctx.strokeStyle=ctx.fillStyle=g;}
 if(brush.value==="glow"&&t==="brush"){ctx.shadowColor=color.value;ctx.shadowBlur=s;}
 if(brush.value==="calligraphy"&&t==="brush")ctx.lineWidth=s*(.4+.6*Math.abs(Math.sin(Math.atan2(b.y-a.y,b.x-a.x))));
 ctx.beginPath();const dx=b.x-a.x,dy=b.y-a.y;
 if(t==="brush"&&brush.value==="spray"){for(let i=0;i<Math.min(80,s*2);i++){const angle=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*s/2;ctx.fillRect(b.x+Math.cos(angle)*r,b.y+Math.sin(angle)*r,1.5,1.5);}}
 else if(["brush","eraser","line"].includes(t)){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x+.001,b.y);ctx.stroke();}
 else if(t==="rectangle"||t==="square"){const d=Math.max(Math.abs(dx),Math.abs(dy));ctx.strokeRect(a.x,a.y,t==="square"?Math.sign(dx||1)*d:dx,t==="square"?Math.sign(dy||1)*d:dy);}
 else if(t==="circle"){ctx.arc(a.x,a.y,Math.hypot(dx,dy),0,Math.PI*2);ctx.stroke();}
 else {const n=t==="triangle"?3:t==="pentagon"?5:6,r=Math.hypot(dx,dy);for(let i=0;i<n;i++){const angle=i*Math.PI*2/n-Math.PI/2;const x=a.x+Math.cos(angle)*r,y=a.y+Math.sin(angle)*r;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.stroke();}
 ctx.restore();};
 const composite=(background=false)=>{const c=el("canvas");c.width=W;c.height=H;const x=c.getContext("2d")!;if(background){x.fillStyle=p.paintBackground;x.fillRect(0,0,W,H);}x.drawImage(ref,0,0);x.drawImage(canvas,0,0);return c;};
 canvas.onpointerdown=e=>{if(e.button!==0||busy)return;first=last=pointer(e);if(dragImage.checked&&imageBitmap){dragStart={...position};down=true;canvas.setPointerCapture(e.pointerId);return;}if(!enabled.checked)return;if(tool.value==="eyedropper"){const v=composite(true).getContext("2d")!.getImageData(Math.min(W-1,Math.floor(first.x)),Math.min(H-1,Math.floor(first.y)),1,1).data;color.value="#"+[v[0],v[1],v[2]].map(x=>x.toString(16).padStart(2,"0")).join("");tool.value="brush";return;}record();down=true;canvas.setPointerCapture(e.pointerId);if(["brush","eraser"].includes(tool.value))stroke(first,first);else preview=ctx.getImageData(0,0,W,H);};
 canvas.onpointermove=e=>{if(!down)return;const b=pointer(e);if(dragImage.checked&&imageBitmap){position={x:clamp(dragStart.x+b.x-first.x,Math.max(0,W-imageSize.x)),y:clamp(dragStart.y+b.y-first.y,Math.max(0,H-imageSize.y))};renderRef();}else if(preview){ctx.putImageData(preview,0,0);stroke(first,b);status.textContent=Math.round(Math.abs(b.x-first.x))+" × "+Math.round(Math.abs(b.y-first.y));}else stroke(last,b);last=b;};
 canvas.onpointerup=canvas.onpointercancel=()=>{down=false;preview=undefined;};
 const importImage=control("file","");importImage.accept="image/png,image/jpeg,image/webp";importImage.onchange=async()=>{const f=importImage.files?.[0];if(!f)return;try{const src=await localRaster(f,960),i=await image(src);if(!root.isConnected)return;reference=src;imageBitmap=i;const scale=Math.min(W*.7/i.width,H*.7/i.height,1);imageSize={x:i.width*scale,y:i.height*scale};position={x:(W-imageSize.x)/2,y:(H-imageSize.y)/2};renderRef();}catch(e){status.textContent=e instanceof Error?e.message:"Image failed.";}};
 const project=():Project=>({format:"blockxy-paint",version:1,drawing:canvas.toDataURL(),image:reference,position,size:imageSize});
 const loadProject=async(raw:string)=>{if(raw.length>6000000)throw Error("Project too large.");const q=validatePaintProject(JSON.parse(raw)),d=await image(q.drawing),r=q.image?await image(q.image):undefined;if(!root.isConnected)return;ctx.clearRect(0,0,W,H);ctx.drawImage(d,0,0,W,H);reference=q.image;imageBitmap=r;position=q.position;imageSize=q.size;history=[];redo=[];renderRef();status.textContent="Project loaded.";};
 const loadFile=control("file","");loadFile.accept=".json,application/json";loadFile.onchange=async()=>{try{const f=loadFile.files?.[0];if(f&&f.size<=6000000)await loadProject(await f.text());else throw Error("Project too large.");}catch(e){status.textContent=e instanceof Error?e.message:"Invalid project.";}};
 const exportImage=(type:"png"|"jpeg")=>composite(type==="jpeg"||showBackground.checked).toBlob(b=>{if(b)download(b,"blockxy-art."+(type==="png"?"png":"jpg"));},"image/"+type,Number(quality.value)/100);
 for(const [label,input] of [["Paint enabled",enabled],["Canvas background",showBackground],["Tool",tool],["Brush style",brush],["Color",color],["Size",size],["Opacity",opacity],["Gradient",gradient],["Start",startColor],["End",endColor],["Local reference image",importImage],["Move image",dragImage],["JPG quality",quality],["Import project",loadFile]] as const)controls.append(field(label,input));
 controls.append(btn("Undo",()=>void undo()),btn("Redo",()=>void redoDraw()),btn("Clear drawing",()=>{if(confirm("Clear drawing?")){record();ctx.clearRect(0,0,W,H);}}),btn("Remove reference",()=>{reference="";imageBitmap=undefined;renderRef();}),btn("Export PNG",()=>exportImage("png")),btn("Export JPG",()=>exportImage("jpeg")),btn("Save project",()=>{try{localStorage.setItem(KEY,JSON.stringify(project()));status.textContent="Saved locally.";}catch{status.textContent="Storage full. Export JSON instead.";}}),btn("Load project",()=>{const s=localStorage.getItem(KEY);if(s)void loadProject(s).catch(e=>status.textContent=String(e));else status.textContent="No saved project.";}),btn("Export JSON",()=>download(new Blob([JSON.stringify(project())],{type:"application/json"}),"blockxy-art.json")),status);
 root.classList.add("paint-workspace");root.append(stage,controls);
}
