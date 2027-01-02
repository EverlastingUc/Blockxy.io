import * as THREE from "three";
import {VoxelWorld} from "./world/world";
import {BlockId,getBlockDefinition} from "./world/registry";
import {targetBlock} from "./world/targeting";
import type {VoxelPosition} from "./world/coordinates";
type Api=<T>(op:string,input?:object)=>Promise<T>;
type Block=VoxelPosition&{id:BlockId;owned?:boolean;readyAt?:number};
type State={position:VoxelPosition;revision:number;balance:number;blocks:Block[];nodes:Block[];now:number;limits:{radius:number;height:number;blocks:number};prices:Record<string,number>;editable:boolean;build:string};
const colors:Record<number,number>={[BlockId.Grass]:0x84a95c,[BlockId.Stone]:0x818b91,[BlockId.Cobblestone]:0x67747d,[BlockId.OakPlanks]:0xc09762,[BlockId.Bricks]:0xb76c51,[BlockId.Wool]:0xe8e4cf,[BlockId.CoalOre]:0x3f6269,[BlockId.IronOre]:0xa57a54};
export function mountClanBase(root:HTMLElement,api:Api){
  let closed=false,busy=false,state:State|undefined,yaw=0,pitch=-.16,material=BlockId.Cobblestone;
  let offset=0,lastGeometry="",frame=0,poll=0;
  const world=new VoxelWorld(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(73,1,.05,60),geometry=new THREE.BoxGeometry(1,1,1);
  scene.background=new THREE.Color(0xa5d9ed);scene.fog=new THREE.Fog(0xa5d9ed,25,48);scene.add(new THREE.HemisphereLight(0xe9f8ff,0x87936e,2));
  const sun=new THREE.DirectionalLight(0xfff5d5,2.2);sun.position.set(8,16,10);scene.add(sun);
  const meshes:THREE.InstancedMesh<THREE.BoxGeometry,THREE.MeshStandardMaterial>[]=[];
  const outline=new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial({color:0xfff6b5,depthTest:false}));outline.scale.setScalar(1.006);outline.renderOrder=10;outline.visible=false;scene.add(outline);
  const node=(tag:string,text="",name="")=>{const el=document.createElement(tag);el.textContent=text;el.className=name;return el;};
  const button=(text:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=text;b.onclick=fn;return b;};
  const status=node("p","","clan-status"),summary=node("p","Loading base…"),view=node("div","","clan-base-view"),cross=node("span","+","clan-base-crosshair"),target=node("p","Aim at a block.","clan-base-target");
  status.role="status";root.append(summary,view,target,status);view.append(cross);
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:"low-power"});}catch{status.textContent="WebGL is unavailable on this device.";outline.geometry.dispose();outline.material.dispose();geometry.dispose();return ()=>{};}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));view.prepend(renderer.domElement);renderer.domElement.tabIndex=0;renderer.domElement.setAttribute("aria-label","First-person clan base. Use WASD to move and drag to look.");
  const actions=node("div","","clan-base-controls"),moveControls=node("div","","clan-base-controls"),picker=document.createElement("select");picker.setAttribute("aria-label","Building block");root.append(moveControls,actions);
  function cameraDirection(){return camera.getWorldDirection(new THREE.Vector3());}
  function aim(){return targetBlock(camera.position,cameraDirection(),p=>world.getBlock(p)!==BlockId.Air,5);}
  function displayTarget(){
    const hit=aim();outline.visible=!!hit;
    if(hit){outline.position.set(hit.position.x,hit.position.y,hit.position.z);const id=world.getBlock(hit.position);const r=state?.nodes.find(r=>r.x===hit.position.x&&r.y===hit.position.y&&r.z===hit.position.z);const wait=r?Math.max(0,Math.ceil(((r.readyAt??0)-(Date.now()+offset))/1000)):0;target.textContent=getBlockDefinition(id).label+(r?wait?" · regenerating "+wait+"s":" · ready to gather":"");}
    else target.textContent="Aim at a block.";
  }
  function draw(){
    if(closed)return;frame=0;camera.rotation.order="YXZ";camera.rotation.set(pitch,yaw,0);displayTarget();renderer.render(scene,camera);
  }
  function schedule(){if(!closed&&!frame)frame=requestAnimationFrame(draw);}
  function layout(){const w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();schedule();}
  const resize=new ResizeObserver(layout);resize.observe(view);layout();
  function refreshGeometry(next:State){
    const signature=JSON.stringify([next.revision,next.blocks,next.limits.radius]);
    if(signature===lastGeometry)return;lastGeometry=signature;
    for(const mesh of meshes){scene.remove(mesh);mesh.material.dispose();mesh.dispose();}meshes.length=0;
    world.clear();const groups=new Map<number,VoxelPosition[]>();
    const add=(p:VoxelPosition,id:BlockId)=>{world.setBlock(p,id);const list=groups.get(id)??[];list.push(p);groups.set(id,list);};
    for(let x=-next.limits.radius;x<=next.limits.radius;x++)for(let z=-next.limits.radius;z<=next.limits.radius;z++)add({x,y:0,z},BlockId.Grass);
    for(const b of [...next.blocks,...next.nodes])add(b,b.id);
    const matrix=new THREE.Matrix4();
    for(const [id,points] of groups){const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color:colors[id]??0xaabbbb,roughness:1}),points.length);points.forEach((p,i)=>mesh.setMatrixAt(i,matrix.makeTranslation(p.x,p.y,p.z)));mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);meshes.push(mesh);}
  }
  function update(next:State){
    if(closed)return;state=next;offset=next.now-Date.now();refreshGeometry(next);camera.position.set(next.position.x,next.position.y+1.12,next.position.z);
    summary.textContent=next.balance+" clan credits · "+next.blocks.length+" / "+next.limits.blocks+" blocks";
    if(!picker.options.length){for(const [id,price] of Object.entries(next.prices)){const opt=document.createElement("option");opt.value=id;opt.textContent=getBlockDefinition(Number(id)).label+" · "+price+" credits";picker.append(opt);}picker.value=String(material);}
    picker.disabled=!next.editable;actions.querySelectorAll<HTMLButtonElement>("[data-build]").forEach(b=>b.disabled=!next.editable);schedule();
  }
  async function request(op:string,input:object={}){
    if(closed||busy)return;busy=true;status.textContent="";
    try{update(await api<State>(op,input));}catch(e){if(!closed){status.textContent=e instanceof Error?e.message:"Base request failed.";try{update(await api<State>("clan-base-state"));}catch{/* keep last verified state */}}}finally{busy=false;}
  }
  function step(forward:number,right:number){
    if(!state)return;const dir=cameraDirection(),x=dir.x*forward-dir.z*right,z=dir.z*forward+dir.x*right;
    const dx=Math.abs(x)>Math.abs(z)?Math.sign(x):0,dz=dx===0?Math.sign(z):0;if(dx||dz)void request("clan-base-move",{dx,dz});
  }
  function interact(kind:"mine"|"place"|"break"){
    if(!state)return;const hit=aim();if(!hit){status.textContent="Aim at a nearby block first.";return;}
    const p=hit.position;
    if(kind==="place"){if(!state.editable)return;void request("clan-base-place",{position:{x:p.x+hit.normal.x,y:p.y+hit.normal.y,z:p.z+hit.normal.z},block:material,revision:state.revision});}
    else if(kind==="mine")void request("clan-base-mine",{position:p});
    else if(state.editable)void request("clan-base-break",{position:p,revision:state.revision});
  }
  moveControls.append(button("Forward",()=>step(1,0)),button("Left",()=>step(0,-1)),button("Back",()=>step(-1,0)),button("Right",()=>step(0,1)),button("Return to spawn",()=>void request("clan-base-spawn")));
  const place=button("Place block",()=>interact("place")),remove=button("Remove block",()=>interact("break"));place.dataset.build="";remove.dataset.build="";
  actions.append(button("Gather",()=>interact("mine")),picker,place,remove);picker.onchange=()=>{material=Number(picker.value);};
  const canvas=renderer.domElement;let drag:{id:number;x:number;y:number}|undefined;
  canvas.onpointerdown=e=>{canvas.focus();canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};};
  canvas.onpointermove=e=>{if(drag?.id!==e.pointerId)return;yaw-=(e.clientX-drag.x)*.006;pitch=THREE.MathUtils.clamp(pitch-(e.clientY-drag.y)*.006,-1.42,1.42);drag.x=e.clientX;drag.y=e.clientY;schedule();};
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=undefined;};
  canvas.onkeydown=e=>{
    if(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyF","KeyE","KeyR"].includes(e.code)){e.preventDefault();e.stopPropagation();}
    if(e.code==="KeyW")step(1,0);else if(e.code==="KeyS")step(-1,0);else if(e.code==="KeyA")step(0,-1);else if(e.code==="KeyD")step(0,1);
    else if(e.code==="ArrowLeft")yaw+=.17;else if(e.code==="ArrowRight")yaw-=.17;else if(e.code==="ArrowUp")pitch=Math.min(1.42,pitch+.13);else if(e.code==="ArrowDown")pitch=Math.max(-1.42,pitch-.13);
    else if(!e.repeat&&e.code==="KeyF")interact("mine");else if(!e.repeat&&e.code==="KeyE")interact("place");else if(!e.repeat&&e.code==="KeyR")interact("break");schedule();
  };
  root.append(node("small","Drag to look · WASD to move · F gather · E place · R remove"));
  void request("clan-base-state");poll=window.setInterval(()=>{if(!document.hidden&&!busy){void request("clan-base-state");}schedule();},2500);
  return ()=>{closed=true;window.clearInterval(poll);if(frame)cancelAnimationFrame(frame);resize.disconnect();for(const mesh of meshes){mesh.material.dispose();mesh.dispose();}outline.geometry.dispose();outline.material.dispose();geometry.dispose();renderer.dispose();renderer.forceContextLoss();world.clear();};
}
