import type { Preferences } from "../settings/preferences";
import { normalize,subtract,length,type Vec3 } from "../physics/kinematics";
import { dot,dopplerRatio,echoDelay,occlusion,reverberationTime } from "../physics/hard/fields";
import { BlockId } from "../world/registry";
export type SurfaceSound="stone"|"wood"|"soft"|"water"|"metal";
export function surfaceSound(id:BlockId):SurfaceSound {
  if(id===BlockId.Water||id===BlockId.FlowingWater)return "water";
  if([BlockId.OakLog,BlockId.OakPlanks,BlockId.Ladder].includes(id))return "wood";
  if([BlockId.Grass,BlockId.Dirt,BlockId.Sand,BlockId.Snow,BlockId.Wool].includes(id))return "soft";
  if(id===BlockId.Conveyor)return "metal";
  return "stone";
}
export function attenuation(distance:number,reference=1,rolloff=1):number {
  return reference/(reference+Math.max(0,rolloff)*Math.max(0,distance-reference));
}
const profiles:Record<SurfaceSound,{duration:number;frequency:number;gain:number}>={
  stone:{duration:.09,frequency:1200,gain:.12},wood:{duration:.14,frequency:650,gain:.14},
  soft:{duration:.12,frequency:340,gain:.10},water:{duration:.25,frequency:950,gain:.18},
  metal:{duration:.13,frequency:2400,gain:.10},
};
/** Procedural non-musical impact noises, positioned with the Web Audio HRTF panner. */
export class SpatialSound {
  onCue?: (kind:SurfaceSound,point:Vec3,category?: "footsteps"|"breaking"|"placement"|"water")=>void;
  private voices=0;
  private ctx?:AudioContext;
  private master?:GainNode;
  private settings?:Preferences;
  configure(p:Preferences):void {
    this.settings=p;
    this.refreshVolume();
  }
  refreshVolume():void {
    const p=this.settings;
    if(this.master&&p)this.master.gain.value=p.muted||(p.muteUnfocused&&(document.hidden||!document.hasFocus()))?0:p.master*p.effects/10000;
  }
  async preview(p:Preferences):Promise<void> {
    await this.enable();
    const ctx=this.ctx!;
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.12),ctx.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-5*i/data.length);
    const source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=buffer;gain.gain.value=p.muted?0:.10*p.master*p.effects/10000;
    source.connect(gain).connect(ctx.destination);
    source.onended=()=>{source.disconnect();gain.disconnect();};source.start();
  }
  private receiver:Vec3={x:0,y:0,z:0};
  private velocity:Vec3={x:0,y:0,z:0};
  private underwater=false;
  private obstruction?: (p:Vec3)=>boolean;
  private impulse?:AudioBuffer;
  environment(velocity:Vec3,underwater:boolean,solid:(p:Vec3)=>boolean):void{
    this.velocity={...velocity};this.underwater=underwater;this.obstruction=solid;
  }
  async enable():Promise<void>{
    this.ctx??=new AudioContext();if(!this.master){this.master=this.ctx.createGain();this.master.connect(this.ctx.destination);this.refreshVolume();}if(this.ctx.state==="suspended")await this.ctx.resume();
  }
  listener(position:Vec3,forward:Vec3):void{
    this.receiver={...position};
    if(!this.ctx)return;
    const l=this.ctx.listener,t=this.ctx.currentTime;
    l.positionX.setValueAtTime(position.x,t);l.positionY.setValueAtTime(position.y,t);l.positionZ.setValueAtTime(position.z,t);
    l.forwardX.setValueAtTime(forward.x,t);l.forwardY.setValueAtTime(forward.y,t);l.forwardZ.setValueAtTime(forward.z,t);
  }
  play(kind:SurfaceSound,point:Vec3,velocity:Vec3={x:0,y:0,z:0},category?:"footsteps"|"breaking"|"placement"|"water"):void {
    this.onCue?.(kind,point,category);
    const ctx=this.ctx;if(!ctx||ctx.state!=="running"||this.voices>=12)return;this.voices++;
    const profile=profiles[kind],buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*profile.duration),ctx.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-5*i/data.length);
    const source=ctx.createBufferSource();source.buffer=buffer;
    const direction=normalize(subtract(point,this.receiver)),speed=this.underwater?1480:343;
    const blocked=this.obstruction?occlusion(this.receiver,point,this.obstruction):0;
    source.playbackRate.value=dopplerRatio(dot(this.velocity,direction),-dot(velocity,direction),speed);
    const filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=Math.max(120,profile.frequency*(this.underwater?.23:1)*(1-.8*blocked));
    const volume=ctx.createGain();volume.gain.value=profile.gain*(1-.7*blocked)*(category&&this.settings?this.settings[category]/100:1);
    const panner=new PannerNode(ctx,{panningModel:"HRTF",distanceModel:"inverse",refDistance:1,rolloffFactor:1,positionX:point.x,positionY:point.y,positionZ:point.z});
    source.connect(filter).connect(volume).connect(panner).connect(this.master!);
    // Bounded echo and short room-tail approximation. Keep the source graph alive
    // until the delayed signal and convolution tail have finished.
    const delay=ctx.createDelay(.3),echo=ctx.createGain();
    delay.delayTime.value=Math.min(.25,echoDelay(Math.max(2,length(subtract(point,this.receiver))*.5),speed));
    echo.gain.value=this.underwater?.18:.08+blocked*.14;
    panner.connect(delay).connect(echo).connect(this.master!);
    if(!this.impulse){
      const duration=Math.min(.45,reverberationTime(60,35));
      this.impulse=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
      const impulse=this.impulse.getChannelData(0);
      for(let i=0;i<impulse.length;i++)impulse[i]=(Math.random()*2-1)*Math.exp(-6*i/impulse.length);
    }
    const room=ctx.createConvolver(),wet=ctx.createGain();room.buffer=this.impulse;wet.gain.value=.035+blocked*.05;
    panner.connect(room).connect(wet).connect(this.master!);
    source.onended=()=>{window.setTimeout(()=>{this.voices--;for(const node of [source,filter,volume,panner,delay,echo,room,wet])node.disconnect();},500);};
    source.start();
  }
}
