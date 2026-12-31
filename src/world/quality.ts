export const MIB=1024**2;
/** Conservative degradation and hysteresis. Memory is engine buffers, not total RAM. */
export class Quality {
  samples:number[]=[];
  p95=0;
  scale=1;
  limit=12;
  budget=4;
  pressure=false;
  private stable=0;
  reset(){this.samples=[];this.scale=1;this.limit=12;this.budget=4;this.pressure=false;this.stable=0;}
  record(seconds:number,bytes:number,targetFps=60,capMiB=96,requestedBudget=4){
    if(!Number.isFinite(seconds)||seconds<=0)return false;
    this.samples.push(1000*seconds);
    if(this.samples.length<120)return false;
    this.samples.sort((a,b)=>a-b);this.p95=this.samples[Math.floor((this.samples.length-1)*.95)];this.samples=[];
    const before=[this.scale,this.limit,this.budget,this.pressure].join();
    const frameBudget=1000/Math.max(30,targetFps||60),capacity=capMiB*MIB;
    this.pressure=bytes>capacity;
    if(this.pressure||this.p95>frameBudget*1.55){
      this.stable=0;this.scale=Math.max(.5,Math.round((this.scale-.1)*100)/100);
      this.limit=Math.max(2,this.limit-(this.pressure?2:1));this.budget=Math.max(1,this.budget-1);
    }else if(this.p95<frameBudget*1.15&&bytes<capacity*.7){
      if(++this.stable>=2){this.scale=Math.min(1,Math.round((this.scale+.05)*100)/100);this.limit=Math.min(12,this.limit+1);this.budget=Math.min(requestedBudget,this.budget+1);this.stable=0;}
    }else this.stable=0;
    this.budget=Math.min(this.budget,requestedBudget);
    return before!==[this.scale,this.limit,this.budget,this.pressure].join();
  }
}
