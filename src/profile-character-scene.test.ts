import {afterEach,describe,expect,it,vi} from "vitest";
import * as THREE from "three";
import {MenuCharacter,loadMenuCharacter} from "./menu-character";
import {ProfileCharacterScene} from "./profile-character-scene";

vi.mock("./menu-character",async importOriginal=>{
  const actual=await importOriginal<typeof import("./menu-character")>();
  return {...actual,loadMenuCharacter:vi.fn()};
});
const quality={motion:false,resolution:100,particles:false,flashReduction:false};
function rendererFixture(){
  const size=new THREE.Vector2(800,600);
  let pixelRatio=1;
  const renderer={getSize:(v:THREE.Vector2)=>v.copy(size),getPixelRatio:()=>pixelRatio,
    setPixelRatio:(value:number)=>{pixelRatio=value;},setSize:(width:number,height:number)=>size.set(width,height),render:vi.fn()};
  return {renderer,view:renderer as unknown as THREE.WebGLRenderer};
}
function makeCharacter(){
  return new MenuCharacter(new THREE.Mesh(new THREE.BoxGeometry(1,2,1),new THREE.MeshLambertMaterial()),[],{url:"/owned.glb"});
}
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
describe("asset-dependent profile portrait",()=>{
  it("frames a supplied model with lighting and ground, and skips draws until it loads",async()=>{
    vi.stubGlobal("devicePixelRatio",1);
    const character=makeCharacter(),dispose=vi.spyOn(character,"dispose");
    vi.mocked(loadMenuCharacter).mockResolvedValue(character);
    const {renderer,view}=rendererFixture();
    const portrait=new ProfileCharacterScene(view,{clientWidth:300,clientHeight:500} as HTMLElement,{url:"/owned.glb"});
    expect(portrait.render(0,quality)).toBe(false);
    await Promise.resolve();
    expect(portrait.render(10,quality)).toBe(true);
    expect(character.landed).toBe(true);
    const [scene,camera]=renderer.render.mock.calls[0] as unknown as [THREE.Scene,THREE.OrthographicCamera];
    expect(scene.children).toContain(character.root);
    expect(scene.children.some(node=>node instanceof THREE.HemisphereLight)).toBe(true);
    expect(scene.children.some(node=>node instanceof THREE.Mesh&&node.receiveShadow)).toBe(true);
    expect(camera.top).toBeGreaterThan(2);
    portrait.dispose();expect(dispose).toHaveBeenCalledOnce();
  });
  it("disposes a late model when the profile closes during loading",async()=>{
    let resolve!:(character:MenuCharacter)=>void;
    vi.mocked(loadMenuCharacter).mockReturnValue(new Promise(r=>{resolve=r;}));
    const {view}=rendererFixture();
    const character=makeCharacter(),dispose=vi.spyOn(character,"dispose");
    const portrait=new ProfileCharacterScene(view,{clientWidth:300,clientHeight:500} as HTMLElement,{url:"/owned.glb"});
    portrait.dispose();resolve(character);await Promise.resolve();
    expect(dispose).toHaveBeenCalledOnce();
    expect(portrait.render(1,quality)).toBe(false);
  });
});
