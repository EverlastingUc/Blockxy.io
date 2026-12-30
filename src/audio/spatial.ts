import type { Vec3 } from "../physics/kinematics";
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
  private ctx?:AudioContext;
  async enable():Promise<void>{
    this.ctx??=new AudioContext();if(this.ctx.state==="suspended")await this.ctx.resume();
  }
  listener(position:Vec3,forward:Vec3):void{
    if(!this.ctx)return;
    const l=this.ctx.listener,t=this.ctx.currentTime;
    l.positionX.setValueAtTime(position.x,t);l.positionY.setValueAtTime(position.y,t);l.positionZ.setValueAtTime(position.z,t);
    l.forwardX.setValueAtTime(forward.x,t);l.forwardY.setValueAtTime(forward.y,t);l.forwardZ.setValueAtTime(forward.z,t);
  }
  play(kind:SurfaceSound,point:Vec3):void {
    const ctx=this.ctx;if(!ctx||ctx.state!=="running")return;
    const profile=profiles[kind],buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*profile.duration),ctx.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-5*i/data.length);
    const source=ctx.createBufferSource();source.buffer=buffer;
    const filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=profile.frequency;
    const volume=ctx.createGain();volume.gain.value=profile.gain;
    const panner=new PannerNode(ctx,{panningModel:"HRTF",distanceModel:"inverse",refDistance:1,rolloffFactor:1,positionX:point.x,positionY:point.y,positionZ:point.z});
    source.connect(filter).connect(volume).connect(panner).connect(ctx.destination);
    source.onended=()=>{source.disconnect();filter.disconnect();volume.disconnect();panner.disconnect();};
    source.start();
  }
}
