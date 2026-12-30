/** Bounded shallow-column solver. Depth is volume per unit cell area.
 * Closed boundaries; pair transfers conserve mass, except explicit evaporation. */
export interface FluidOptions {
  gravity: number; density: number; viscosity: number; shearExponent: number;
  tension: number; evaporation: number; turbulence: number;
}
export class ShallowFluid {
  readonly depth: Float64Array;
  readonly bed: Float64Array;
  readonly displacement: Float64Array;
  private readonly edges: {a:number;b:number;q:number}[]=[];
  private readonly outgoing: Float64Array;
  private readonly curvature: Float64Array;
  private time=0;
  evaporated=0;
  constructor(readonly width:number,readonly height:number,readonly options:FluidOptions={
    gravity:9.81,density:1000,viscosity:1,shearExponent:1,tension:.08,evaporation:0,turbulence:.1,
  }){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>4096)throw new RangeError("Invalid fluid grid");
    if(Object.values(options).some(n=>!Number.isFinite(n)||n<0)||options.density===0)throw new RangeError("Invalid fluid parameters");
    this.depth=new Float64Array(width*height);this.bed=new Float64Array(width*height);
    this.displacement=new Float64Array(width*height);this.outgoing=new Float64Array(width*height);this.curvature=new Float64Array(width*height);
    for(let z=0;z<height;z++)for(let x=0;x<width;x++){
      const a=z*width+x;
      if(x+1<width)this.edges.push({a,b:a+1,q:0});
      if(z+1<height)this.edges.push({a,b:a+width,q:0});
    }
  }
  volume():number{return this.depth.reduce((a,b)=>a+b,0);}
  surface(i:number):number{return this.bed[i]+this.depth[i]+this.displacement[i];}
  pressure(i:number):number{return this.options.density*this.options.gravity*this.depth[i];}
  displace(i:number,volume:number):void{if(i<0||i>=this.depth.length||!Number.isFinite(volume))throw new RangeError("Invalid displacement");this.displacement[i]=Math.max(0,volume);}
  step(dt:number):void{
    if(!Number.isFinite(dt)||dt<=0||dt>.05)throw new RangeError("Fluid step must be in (0, .05]");
    this.time+=dt;this.outgoing.fill(0);
    const o=this.options;
    this.curvature.fill(0);
    for(const {a,b} of this.edges){
      const difference=this.surface(b)-this.surface(a);
      this.curvature[a]+=difference;this.curvature[b]-=difference;
    }
    for(const e of this.edges){
      const {a,b}=e;const head=this.surface(a)-this.surface(b);
      const shear=Math.max(.05,Math.abs(e.q));
      const viscosity=o.viscosity*Math.pow(shear,o.shearExponent-1);
      const ripple=o.turbulence*Math.sin(this.time*7+a*2.399+b*.53);
      const wet=Math.min(1,Math.max(this.depth[a],this.depth[b]));
      e.q=(e.q+dt*(head*o.gravity*.2-o.tension*(this.curvature[a]-this.curvature[b])+ripple)*wet)*Math.exp(-Math.min(100,viscosity)*dt);
      const volume=e.q*dt;
      this.outgoing[volume>0?a:b]+=Math.abs(volume);
    }
    // Scale ALL simultaneous outgoing transfers, avoiding negative depths or order-dependent overdrafts.
    const allowance=Float64Array.from(this.depth,(d,i)=>Math.min(1,d/Math.max(1e-12,this.outgoing[i])));
    for(const e of this.edges){
      const v=e.q*dt*allowance[e.q>0?e.a:e.b];
      this.depth[e.a]-=v;this.depth[e.b]+=v;
    }
    for(let i=0;i<this.depth.length;i++){
      const amount=Math.min(Math.max(0,this.depth[i]),o.evaporation*dt);
      this.depth[i]=Math.max(0,this.depth[i]-amount);this.evaporated+=amount;
    }
  }
}
