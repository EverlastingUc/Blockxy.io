import type {WebGLRenderer} from "three";
import type {MenuScene,SceneQuality} from "./menu-scene";

export class MenuSceneHost {
  private view?:MenuScene;
  private loading=false;
  private generation=0;
  private failed=false;
  private attached=false;
  private inViewport=true;
  constructor(private renderer:WebGLRenderer,private panel:HTMLElement,private game:HTMLElement,private restore:()=>void) {
    if(typeof IntersectionObserver!=="undefined"){
      // One observation for the lifespan of the menu; scrolling away stops draws.
      const observer=new IntersectionObserver(entries=>{this.inViewport=entries.some(entry=>entry.isIntersecting);});
      observer.observe(panel);
    }
  }
  tick(now:number,enabled:boolean,visible:boolean,quality:SceneQuality){
    if(!enabled){this.leave();return;}
    if(!visible||!this.inViewport||this.failed)return;
    if(!this.view){
      if(this.loading)return;
      this.loading=true;const token=this.generation;
      void import("./menu-scene").then(({MenuScene})=>{
        if(token!==this.generation)return;
        this.view=new MenuScene(this.renderer,this.panel);
      }).catch(()=>{if(token===this.generation)this.failed=true;}).finally(()=>{if(token===this.generation)this.loading=false;});
      return;
    }
    try {
      if(!this.attached){
        this.panel.prepend(this.renderer.domElement);
        this.renderer.domElement.classList.add("menu-scene-canvas");
        this.attached=true;
      }
      this.panel.classList.toggle("scene-ready",this.view.render(now,quality));
    }catch{this.failed=true;this.leave();}
  }
  leave(restoreGraphics=true){
    if(!this.view&&!this.loading&&!this.attached)return;
    this.generation++;this.loading=false;
    this.view?.dispose();this.view=undefined;
    this.panel.classList.remove("scene-ready");
    if(this.attached){
      this.attached=false;
      this.renderer.domElement.classList.remove("menu-scene-canvas");
      this.game.prepend(this.renderer.domElement);
      this.renderer.renderLists.dispose();
      if(restoreGraphics)this.restore();
    }
  }
  contextLost(){this.failed=true;this.leave(false);}
}
