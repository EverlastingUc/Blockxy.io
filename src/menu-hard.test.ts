import {describe,expect,it,vi} from "vitest";
import * as THREE from "three";
import {MenuPad,directionalIndex} from "./menu-navigation";
import {MenuState,MENU_MEMORY_KEY,readMenuMemory,saveMenuMemory,validateMenuMemory} from "./menu-state";
import {islandBlocks,menuBufferScale,MenuScene} from "./menu-scene";
import {MenuCharacter,MENU_CHARACTER,disposeObject} from "./menu-character";

describe("advanced menu navigation",()=>{
  it("chooses spatial rather than document-order neighbours",()=>{
    const points=[{x:10,y:10},{x:110,y:10},{x:14,y:95},{x:110,y:100}];
    expect(directionalIndex(points,0,"right")).toBe(1);
    expect(directionalIndex(points,0,"down")).toBe(2);
    expect(directionalIndex(points,3,"left")).toBe(2);
    expect(directionalIndex(points,0,"up")).toBe(0);
    expect(directionalIndex([],0,"down")).toBe(-1);
  });
  it("supports remapped confirmation, neutral gating and bounded direction repeat",()=>{
    const nav=new MenuPad(),cfg={confirmButton:5,backButton:6,threshold:.6,deadzone:.2};
    const buttons=Array.from({length:16},()=>({pressed:false,touched:false,value:0}));
    const pad={buttons,axes:[0,0]};
    const sample=(now:number,enabled=true)=>nav.sample(pad,cfg,now,enabled);
    buttons[5].value=1;expect(sample(0).confirm).toBe(false);
    buttons[5].value=0;sample(1);
    buttons[5].value=.7;expect(sample(2).confirm).toBe(true);expect(sample(3).confirm).toBe(false);
    buttons[5].value=0;pad.axes[0]=.8;
    expect(sample(4).move).toBe("right");expect(sample(300).move).toBeUndefined();expect(sample(324).move).toBe("right");
    buttons[6].value=1;expect(sample(325).back).toBe(true);expect(sample(326).back).toBe(false);
    nav.reset();expect(sample(400).back).toBe(false);
    buttons[6].value=0;pad.axes[0]=0;sample(401);buttons[12].value=1;expect(sample(402).move).toBe("up");
    expect(sample(403,false).move).toBeUndefined();
  });
  it("rejects stale async tickets and blocks modals while launching or playing",()=>{
    const state=new MenuState();
    expect(state.open("profile")).toBe(true);const ticket=state.ticket();
    state.close();expect(state.isCurrent(ticket,"profile")).toBe(false);
    state.open("play");expect(state.launch()).toBe(true);expect(state.open("friends")).toBe(false);
    state.close();expect(state.screen).toBe("launching");
    state.failed();expect(state.open("play")).toBe(true);
    state.launch();state.entered();expect(state.open("message")).toBe(false);
  });
  it("persists only a valid card and normalized world seed",()=>{
    let raw="";
    const storage={getItem:()=>raw,setItem:(key:string,v:string)=>{expect(key).toBe(MENU_MEMORY_KEY);raw=v;}};
    expect(validateMenuMemory({lastCard:17,lastWorld:"  invalid "})).toEqual({lastCard:null,lastWorld:""});
    expect(saveMenuMemory(storage,{lastCard:0,lastWorld:"test"})).toBe(true);
    expect(readMenuMemory(storage)).toEqual({lastCard:0,lastWorld:"test"});
    raw="{bad";expect(readMenuMemory(storage)).toEqual({lastCard:null,lastWorld:""});
  });
});
describe("bounded original 3D menu",()=>{
  it("keeps the island deterministic, bounded and clear at the character position",()=>{
    const blocks=islandBlocks();
    expect(blocks).toEqual(islandBlocks());
    expect(blocks.length).toBeLessThan(300);
    expect(blocks.some(b=>b.x===0&&b.z===0&&b.y>0)).toBe(false);
    const scale=menuBufferScale(1920,1080,2,150);
    expect(1920*1080*scale**2).toBeLessThanOrEqual(600001);
    expect(menuBufferScale(320,600,3,100)).toBeLessThanOrEqual(1.25);
  });
  it("limits animated draws and renders a static scene only on change",()=>{
    vi.stubGlobal("devicePixelRatio",2);
    const size=new THREE.Vector2(1600,900);
    let ratio=1;
    const render=vi.fn(),renderer={getSize:(v:THREE.Vector2)=>v.copy(size),getPixelRatio:()=>ratio,setPixelRatio:(n:number)=>{ratio=n;},setSize:(w:number,h:number)=>size.set(w,h),render};
    const panel={clientWidth:300,clientHeight:600,addEventListener:vi.fn(),removeEventListener:vi.fn()};
    const scene=new MenuScene(renderer as unknown as THREE.WebGLRenderer,panel as unknown as HTMLElement);
    const quality={motion:true,resolution:100,particles:true,flashReduction:false};
    try{
      scene.render(0,quality);scene.render(10,quality);scene.render(42,quality);expect(render).toHaveBeenCalledTimes(2);
      scene.render(50,{...quality,motion:false});scene.render(1000,{...quality,motion:false});expect(render).toHaveBeenCalledTimes(3);
      panel.clientWidth=320;scene.render(1100,{...quality,motion:false});expect(render).toHaveBeenCalledTimes(4);
      expect(size.x).toBe(320);
    }finally{scene.dispose();vi.unstubAllGlobals();}
  });
  it("leaves character unconfigured and handles an actual supplied model's entrance and cleanup",()=>{
    expect(MENU_CHARACTER).toBeUndefined();
    const geometry=new THREE.BoxGeometry(), material=new THREE.MeshBasicMaterial();
    const mesh=new THREE.Mesh(geometry,material),disposal=vi.spyOn(geometry,"dispose");
    const character=new MenuCharacter(mesh,[],{url:"/owned.glb"});
    expect(character.landed).toBe(false);
    for(let i=0;i<16;i++)character.update(.1,true);
    expect(character.landed).toBe(true);expect(character.root.position.y).toBeCloseTo(.74);
    character.dispose();expect(disposal).toHaveBeenCalledOnce();
    const second=new MenuCharacter(new THREE.Group(),[],{url:"/owned.glb"});
    second.update(.01,false);expect(second.landed).toBe(true);second.dispose();
  });
  it("deduplicates shared resource disposal",()=>{
    const geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial(),group=new THREE.Group();
    const g=vi.spyOn(geometry,"dispose"),m=vi.spyOn(material,"dispose");
    group.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,material));
    disposeObject(group);expect(g).toHaveBeenCalledOnce();expect(m).toHaveBeenCalledOnce();
  });
});
