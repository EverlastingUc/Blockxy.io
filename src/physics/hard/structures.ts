import { add,scale,subtract,length,normalize,type Vec3 } from "../kinematics";
export const stress=(force:number,area:number):number=>force/Math.max(1e-9,area);
export const strain=(length:number,rest:number):number=>(length-rest)/Math.max(1e-9,rest);
export const gearSpeed=(input:number,driverTeeth:number,drivenTeeth:number):number=>-input*driverTeeth/Math.max(1,drivenTeeth);
/** Ideal pulley: trade travel for supporting force. */
export const pulley=(load:number,segments:number,travel:number)=>({effort:load/Math.max(1,segments),ropeTravel:travel*Math.max(1,segments)});
export interface Particle {position:Vec3;previous:Vec3;inverseMass:number}
export interface Bond {a:number;b:number;rest:number;stiffness:number;yieldStrain:number;breakStrain:number;broken:boolean}
export class ConstraintBody {
  readonly particles:Particle[]=[];
  readonly bonds:Bond[]=[];
  add(position:Vec3,mass=1):number{
    this.particles.push({position:{...position},previous:{...position},inverseMass:mass>0?1/mass:0});return this.particles.length-1;
  }
  connect(a:number,b:number,stiffness=.8,yieldStrain=Infinity,breakStrain=Infinity):Bond{
    if(a===b||!this.particles[a]||!this.particles[b])throw new RangeError("Invalid bond");
    const bond={a,b,rest:length(subtract(this.particles[a].position,this.particles[b].position)),stiffness:Math.max(0,Math.min(1,stiffness)),yieldStrain,breakStrain,broken:false};
    this.bonds.push(bond);return bond;
  }
  step(dt:number,acceleration:Vec3={x:0,y:-9.81,z:0},floor=0,iterations=6):void{
    for(const p of this.particles)if(p.inverseMass>0){
      const next=add(add(p.position,scale(subtract(p.position,p.previous),.992)),scale(acceleration,dt*dt));
      p.previous=p.position;p.position=next;
    }
    for(let i=0;i<iterations;i++){
      for(const b of this.bonds){
        if(b.broken)continue;
        const a=this.particles[b.a],c=this.particles[b.b],delta=subtract(c.position,a.position),d=length(delta);
        if(d<1e-9)continue;
        const s=strain(d,b.rest);
        if(Math.abs(s)>b.breakStrain){b.broken=true;continue;}
        if(i===0&&Math.abs(s)>b.yieldStrain)b.rest+=(d-b.rest)*.08;
        const weights=a.inverseMass+c.inverseMass;if(!weights)continue;
        const correction=scale(normalize(delta),(d-b.rest)*b.stiffness/weights);
        a.position=add(a.position,scale(correction,a.inverseMass));c.position=subtract(c.position,scale(correction,c.inverseMass));
      }
      for(const p of this.particles)if(p.inverseMass>0&&p.position.y<floor){p.position.y=floor;p.previous.y=Math.min(p.previous.y,floor);}
    }
  }
}
export interface SupportNode {id:string;mass:number;capacity:number;anchored:boolean;neighbors:string[]}
/** Deterministic load routing along shortest paths to anchored supports.
 * Unsupported and overloaded nodes are removed, then routes are recomputed. */
export function structuralCollapse(nodes:readonly SupportNode[]):string[]{
  const remaining=new Map(nodes.map(n=>[n.id,n])),failed:string[]=[];
  while(remaining.size){
    const parent=new Map<string,string>(),queue=[...remaining.values()].filter(n=>n.anchored).map(n=>n.id);
    const seen=new Set(queue);
    for(let i=0;i<queue.length;i++)for(const other of remaining.get(queue[i])!.neighbors){
      if(!remaining.has(other)||seen.has(other))continue;
      parent.set(other,queue[i]);seen.add(other);queue.push(other);
    }
    const load=new Map([...remaining].map(([id,n])=>[id,n.mass]));
    for(const id of queue.slice().reverse()){const p=parent.get(id);if(p)load.set(p,load.get(p)!+load.get(id)!);}
    const removed=[...remaining.values()].filter(n=>!n.anchored&&(!seen.has(n.id)||load.get(n.id)!>n.capacity));
    if(!removed.length)break;
    for(const n of removed){remaining.delete(n.id);failed.push(n.id);}
  }
  return failed;
}
