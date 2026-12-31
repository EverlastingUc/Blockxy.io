import * as THREE from "three";

export type CharacterAsset = {url:string;idleClip?:string;entryClip?:string;headBone?:string;height?:number};
// Assign the project's own GLB path and available clip names when the actual asset is ready.
export const MENU_CHARACTER: CharacterAsset | undefined = undefined;

export function disposeObject(root:THREE.Object3D) {
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>(),skeletons=new Set<THREE.Skeleton>();
  root.traverse(node=>{
    if(node instanceof THREE.Mesh){
      geometries.add(node.geometry);
      for(const material of Array.isArray(node.material)?node.material:[node.material]){
        materials.add(material);
        for(const value of Object.values(material))if(value instanceof THREE.Texture)textures.add(value);
      }
    }
    if(node instanceof THREE.SkinnedMesh)skeletons.add(node.skeleton);
    if(node instanceof THREE.InstancedMesh)node.dispose();
  });
  for(const skeleton of skeletons)skeleton.dispose();
  for(const texture of textures)texture.dispose();
  for(const material of materials)material.dispose();
  for(const geometry of geometries)geometry.dispose();
}

/** Presentation of an actual supplied model. No fallback/dummy player is created. */
export class MenuCharacter {
  readonly root=new THREE.Group();
  private elapsed=0;
  private finished=false;
  private mixer:THREE.AnimationMixer;
  private idle?:THREE.AnimationAction;
  private entry?:THREE.AnimationAction;
  private head?:THREE.Object3D;
  private headBase?:THREE.Euler;
  constructor(private model:THREE.Object3D, clips:THREE.AnimationClip[], config:CharacterAsset) {
    const pivot=new THREE.Group();pivot.add(model);this.root.add(pivot);
    const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
    if(!box.isEmpty()&&size.y>0){
      const height=Number.isFinite(config.height)?Math.max(.5,Math.min(4,config.height!)):2.6;
      const scale=height/size.y;
      pivot.scale.setScalar(scale);
      pivot.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    }
    this.mixer=new THREE.AnimationMixer(model);
    const idle=clips.find(c=>c.name===config.idleClip),entry=clips.find(c=>c.name===config.entryClip&&c!==idle);
    if(idle)this.idle=this.mixer.clipAction(idle);
    if(entry){this.entry=this.mixer.clipAction(entry);this.entry.setLoop(THREE.LoopOnce,1);this.entry.clampWhenFinished=true;this.entry.play();}
    else this.idle?.play();
    this.head=config.headBone?model.getObjectByName(config.headBone):undefined;
    this.headBase=this.head?.rotation.clone();
    this.root.position.set(2,4,0);
  }
  get landed(){ return this.finished; }
  update(dt:number,motion:boolean,pointerX=0,pointerY=0) {
    dt=Number.isFinite(dt)?Math.min(.1,Math.max(0,dt)):0;
    this.elapsed+=motion?dt:2;
    const t=THREE.MathUtils.clamp(this.elapsed/1.5,0,1),ease=1-(1-t)**3;
    this.root.position.set(2*(1-ease),.74+3.26*(1-ease),0);
    if(t>=1&&!this.finished){
      this.finished=true;
      if(this.idle){this.idle.reset().play();if(this.entry&&motion)this.entry.crossFadeTo(this.idle,.2,false);else this.entry?.stop();}
      else this.entry?.stop();
    }
    if(motion)this.mixer.update(dt);
    if(this.head&&this.headBase&&this.finished){
      const blend=motion?1-Math.exp(-dt*8):1;
      this.head.rotation.y=THREE.MathUtils.lerp(this.head.rotation.y,this.headBase.y+(motion?THREE.MathUtils.clamp(pointerX,-1,1)*.2:0),blend);
      this.head.rotation.x=THREE.MathUtils.lerp(this.head.rotation.x,this.headBase.x+(motion?THREE.MathUtils.clamp(pointerY,-1,1)*.12:0),blend);
    }
  }
  dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.model);disposeObject(this.model);this.root.removeFromParent();}
}

export async function loadMenuCharacter(config:CharacterAsset):Promise<MenuCharacter>{
  const url=new URL(config.url,location.href);
  if(url.origin!==location.origin||!["http:","https:"].includes(url.protocol))throw Error("Menu character must be a local asset.");
  const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
  const gltf=await new GLTFLoader().loadAsync(url.href);
  try{return new MenuCharacter(gltf.scene,gltf.animations,config);}catch(error){disposeObject(gltf.scene);throw error;}
}
