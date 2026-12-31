import * as THREE from "three";
import {disposeObject,loadMenuCharacter,type CharacterAsset,type MenuCharacter} from "./menu-character";
import {menuBufferScale,type SceneQuality} from "./menu-scene";

/** Uses the same model/animations as the main menu, but frames a full-body portrait. */
export class ProfileCharacterScene {
  private scene=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-2,2,2,-2,.1,50);
  private character?:MenuCharacter;
  private disposed=false;
  private lastFrame=-Infinity;
  private lastWidth=0;
  private lastHeight=0;
  private lastScale=0;
  private lastMotion?:boolean;
  private readonly size=new THREE.Vector2();
  private readonly sun=new THREE.DirectionalLight(0xffefd7,2.3);
  constructor(private renderer:THREE.WebGLRenderer,private panel:HTMLElement,asset:CharacterAsset){
    this.scene.background=new THREE.Color(0xd1ecfb);
    this.scene.add(new THREE.HemisphereLight(0xf0faff,0x829aaa,2));
    this.sun.position.set(-4,7,5);this.sun.castShadow=true;this.sun.shadow.mapSize.set(512,512);
    Object.assign(this.sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.5,far:20});
    this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.bias=-.0004;
    this.scene.add(this.sun);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshLambertMaterial({color:0xb8d8e8}));
    ground.rotation.x=-Math.PI/2;ground.position.y=.73;ground.receiveShadow=true;this.scene.add(ground);
    void loadMenuCharacter(asset).then(character=>{
      if(this.disposed){character.dispose();return;}
      this.character=character;
      character.root.traverse(node=>{if(node instanceof THREE.Mesh){node.castShadow=true;node.receiveShadow=true;}});
      this.scene.add(character.root);
    }).catch(()=>{/* No dummy model is shown if the real asset is unavailable. */});
  }
  render(now:number,quality:SceneQuality):boolean{
    if(this.disposed||!this.character)return false;
    const width=Math.round(this.panel.clientWidth),height=Math.round(this.panel.clientHeight);
    if(width<1||height<1)return false;
    const scale=menuBufferScale(width,height,devicePixelRatio,quality.resolution);
    this.renderer.getSize(this.size);
    const resize=width!==this.lastWidth||height!==this.lastHeight||scale!==this.lastScale||this.size.x!==width||this.size.y!==height||Math.abs(this.renderer.getPixelRatio()-scale)>.001;
    if(!resize&&quality.motion===this.lastMotion&&(!quality.motion||now-this.lastFrame<1000/24))return true;
    if(resize){
      this.renderer.setPixelRatio(scale);this.renderer.setSize(width,height,false);
      const aspect=width/height,vertical=Math.max(5.4,3.8/aspect);
      Object.assign(this.camera,{left:-vertical*aspect/2,right:vertical*aspect/2,top:vertical/2,bottom:-vertical/2});
      this.camera.updateProjectionMatrix();this.lastWidth=width;this.lastHeight=height;this.lastScale=scale;
    }
    const delta=Number.isFinite(this.lastFrame)?Math.min(.1,Math.max(0,(now-this.lastFrame)/1000)):0;
    this.lastFrame=now;this.lastMotion=quality.motion;
    this.character.update(delta,quality.motion);
    this.camera.position.set(4,3,7);this.camera.lookAt(0,2.15,0);
    this.renderer.render(this.scene,this.camera);
    return true;
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.character?.dispose();this.sun.shadow.dispose();disposeObject(this.scene);this.scene.clear();
  }
}
