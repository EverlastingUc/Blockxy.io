import * as THREE from "three";
import {disposeObject,loadMenuCharacter,MENU_CHARACTER,type MenuCharacter} from "./menu-character";

export type SceneQuality={motion:boolean;resolution:number;particles:boolean;flashReduction:boolean};
export function menuBufferScale(width:number,height:number,dpr:number,resolution:number):number{
  const pixels=Math.max(1,width*height);
  return Math.min(1.25,Math.max(.25,dpr)*Math.max(.5,Math.min(1,resolution/100)),Math.sqrt(600000/pixels));
}
type Block={x:number;y:number;z:number;size?:number;color:number};
/** Hand-authored voxel island, with a clear central platform for a future character. */
export function islandBlocks():Block[]{
  const blocks:Block[]=[];
  for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++){
    if(Math.abs(x)===4&&Math.abs(z)===3)continue;
    blocks.push({x,y:0,z,color:(x+z)%2===0?0x82b65a:0x91c368});
    blocks.push({x,y:-1,z,color:0xa97952});
    if(Math.abs(x)<=3&&Math.abs(z)<=2)blocks.push({x,y:-2,z,color:0x8997a3});
    if(Math.abs(x)<=2&&Math.abs(z)<=1)blocks.push({x,y:-3,z,color:0x758692});
  }
  for(const [x,z] of [[-3,-2],[3,-2]]){
    for(let y=1;y<=3;y++)blocks.push({x,y,z,color:0x9e704c});
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)blocks.push({x:x+dx,y:4,z:z+dz,color:(dx+dz)%2?0x64a65e:0x7dbc69});
    blocks.push({x,y:5,z,color:0x8dc56d});
  }
  for(let x=-4;x<=-3;x++)for(let z=1;z<=2;z++)blocks.push({x,y:1,z,color:0xa3adb5});
  for(const x of [2,4])blocks.push({x,y:1,z:3,color:0x94a6ac});
  return blocks;
}
function instanced(blocks:Block[],geometry:THREE.BoxGeometry,material:THREE.MeshLambertMaterial) {
  const mesh=new THREE.InstancedMesh(geometry,material,blocks.length),matrix=new THREE.Matrix4(),color=new THREE.Color();
  blocks.forEach((b,i)=>{const size=b.size??1;matrix.makeScale(size,size,size);matrix.setPosition(b.x,b.y,b.z);mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setHex(b.color));});
  mesh.computeBoundingSphere();
  return mesh;
}
export class MenuScene {
  private scene=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-6,6,6,-6,.1,100);
  private sun=new THREE.DirectionalLight(0xffeed1,2);
  private sky=new THREE.HemisphereLight(0xe1f4ff,0x9aaf96,1.6);
  private clouds:THREE.Group[]=[];
  private water:THREE.Mesh[]=[];
  private rain:THREE.InstancedMesh;
  private clock=0;
  private lastFrame=-Infinity;
  private previousWidth=0;private previousHeight=0;private previousScale=0;
  private disposed=false;
  private character?:MenuCharacter;
  private pointer={x:0,y:0};
  private dirty=true;
  private lastMotion?:boolean;
  private readonly size=new THREE.Vector2();
  constructor(private renderer:THREE.WebGLRenderer,private panel:HTMLElement) {
    const cube=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshLambertMaterial({color:0xffffff});
    this.scene.background=new THREE.Color(0xa8dff7);
    this.sun.position.set(-7,12,6);
    const terrain=instanced(islandBlocks(),cube,mat);terrain.receiveShadow=true;this.scene.add(this.sun,this.sky,terrain);
    const platform=new THREE.Mesh(cube,new THREE.MeshLambertMaterial({color:0xa6cc81}));platform.scale.set(2.8,.24,2.8);platform.position.set(0,.62,0);platform.receiveShadow=true;this.scene.add(platform);
    const waterMaterial=new THREE.MeshLambertMaterial({color:0x36b1da});
    for(let i=0;i<4;i++){
      const block=new THREE.Mesh(cube,waterMaterial);block.scale.set(1,.16,1);block.position.set(3,.58,3-i);this.scene.add(block);
    }
    for(let i=0;i<4;i++){
      const block=new THREE.Mesh(cube,waterMaterial);block.scale.set(.9,.68,.28);block.position.set(3,.45-i*.68,3.62);this.water.push(block);this.scene.add(block);
    }
    const cloudMaterial=new THREE.MeshLambertMaterial({color:0xf4fbff});
    for(const [x,y,z] of [[-5,6,-3],[4,7,-6]]){
      const cloud=new THREE.Group();
      for(const [dx,dy,dz] of [[0,0,0],[1,0,0],[.5,.55,0],[-1,0,0]]){
        const mesh=new THREE.Mesh(cube,cloudMaterial);mesh.scale.set(1.15,.55,.9);mesh.position.set(dx,dy,dz);cloud.add(mesh);
      }
      cloud.position.set(x,y,z);this.clouds.push(cloud);this.scene.add(cloud);
    }
    this.rain=new THREE.InstancedMesh(cube,new THREE.MeshBasicMaterial({color:0x8abdd4,transparent:true,opacity:.65}),36);this.rain.frustumCulled=false;this.rain.visible=false;this.scene.add(this.rain);
    panel.addEventListener("pointermove",this.onPointer);panel.addEventListener("pointerleave",this.onPointerLeave);
    if(MENU_CHARACTER)void loadMenuCharacter(MENU_CHARACTER).then(character=>{
      if(this.disposed){character.dispose();return;}this.character=character;
      character.root.traverse(node=>{if(node instanceof THREE.Mesh){node.castShadow=true;node.receiveShadow=true;}});
      this.sun.castShadow=true;this.sun.shadow.mapSize.set(512,512);
      Object.assign(this.sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.5,far:30});
      this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.bias=-.0005;
      this.scene.add(character.root);this.dirty=true;
    }).catch(()=>{ /* Keep the platform empty when the configured asset cannot be loaded. */ });
  }
  private onPointer=(event:PointerEvent)=>{const r=this.panel.getBoundingClientRect();this.pointer={x:(event.clientX-r.left)/Math.max(1,r.width)*2-1,y:(event.clientY-r.top)/Math.max(1,r.height)*2-1};};
  private onPointerLeave=()=>{this.pointer={x:0,y:0};};
  render(now:number,quality:SceneQuality):boolean{
    if(this.disposed)return false;
    const width=Math.round(this.panel.clientWidth),height=Math.round(this.panel.clientHeight);
    if(width<1||height<1)return false;
    const scale=menuBufferScale(width,height,devicePixelRatio,quality.resolution);
    this.renderer.getSize(this.size);
    const resize=width!==this.previousWidth||height!==this.previousHeight||Math.abs(scale-this.previousScale)>.001||this.size.x!==width||this.size.y!==height||Math.abs(this.renderer.getPixelRatio()-scale)>.001;
    if(!resize&&!this.dirty&&quality.motion===this.lastMotion&&(!quality.motion||now-this.lastFrame<1000/24))return true;
    if(resize){
      this.renderer.setPixelRatio(scale);this.renderer.setSize(width,height,false);
      const aspect=width/height,vertical=Math.max(13,11/aspect);
      Object.assign(this.camera,{left:-vertical*aspect/2,right:vertical*aspect/2,top:vertical/2,bottom:-vertical/2});
      this.camera.updateProjectionMatrix();
      this.previousWidth=width;this.previousHeight=height;this.previousScale=scale;
    }
    const dt=Number.isFinite(this.lastFrame)?Math.min(.1,Math.max(0,(now-this.lastFrame)/1000)):0;
    this.lastFrame=now;this.lastMotion=quality.motion;this.dirty=false;
    if(quality.motion)this.clock+=dt;
    const time=this.clock,orbit=quality.motion?Math.sin(time*.12)*.10:0;
    this.camera.position.set(12*Math.cos(orbit)+15*Math.sin(orbit),9,15*Math.cos(orbit)-12*Math.sin(orbit));this.camera.lookAt(0,1,0);
    const daylight=quality.motion&&!quality.flashReduction?.5+.5*Math.sin(time*.055):.5;
    this.sun.intensity=1.65+daylight*.6;this.sky.intensity=1.35+daylight*.25;
    for(let i=0;i<this.clouds.length;i++)this.clouds[i].position.x=(i?4:-5)+(quality.motion?Math.sin(time*.14+i)*.8:0);
    for(let i=0;i<this.water.length;i++)this.water[i].position.z=3.62+(quality.motion?Math.sin(time*3+i)*.045:0);
    this.rain.visible=quality.motion&&quality.particles&&time%80>65&&time%80<75;
    if(this.rain.visible){
      const matrix=new THREE.Matrix4();
      for(let i=0;i<this.rain.count;i++){
        matrix.makeScale(.035,.42,.035);matrix.setPosition(Math.sin(i*12.97)*5, ((i*.77-time*3)%10+10)%10-2, Math.cos(i*7.31)*4);this.rain.setMatrixAt(i,matrix);
      }
      this.rain.instanceMatrix.needsUpdate=true;
    }
    this.character?.update(dt,quality.motion,this.pointer.x,this.pointer.y);
    this.renderer.render(this.scene,this.camera);return true;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    this.panel.removeEventListener("pointermove",this.onPointer);this.panel.removeEventListener("pointerleave",this.onPointerLeave);
    this.character?.dispose();this.sun.shadow.dispose();disposeObject(this.scene);this.scene.clear();
  }
}
