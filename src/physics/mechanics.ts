import RAPIER from "@dimforge/rapier3d-compat";
import type { Vec3 } from "./kinematics";
import {overlapsSolid,type PlayerState,type SolidAt} from "./player";
import { collisionMesh, convexHull } from "../geometry/collision";
import { add, scale, subtract } from "./kinematics";

export const quadraticDrag=(velocity:Vec3, coefficient:number, dt:number):Vec3 => {
  const speed=Math.hypot(velocity.x,velocity.y,velocity.z);
  return scale(velocity,1/(1+Math.max(0,coefficient)*speed*dt));
};
export const torque=(arm:Vec3, force:Vec3):Vec3=>({
  x:arm.y*force.z-arm.z*force.y,y:arm.z*force.x-arm.x*force.z,z:arm.x*force.y-arm.y*force.x,
});
export const boxInertia=(mass:number,size:Vec3):Vec3=>({
  x:mass*(size.y**2+size.z**2)/12,y:mass*(size.x**2+size.z**2)/12,z:mass*(size.x**2+size.y**2)/12,
});
export function centerOfMass(parts:readonly {position:Vec3;mass:number}[]):Vec3 {
  let sum={x:0,y:0,z:0},mass=0;
  for(const p of parts){if(p.mass<=0)throw new RangeError("Mass must be positive");sum=add(sum,scale(p.position,p.mass));mass+=p.mass;}
  if(!mass)throw new RangeError("At least one part is required");
  return scale(sum,1/mass);
}
export function springForce(displacement:Vec3,velocity:Vec3,stiffness:number,damping:number):Vec3 {
  return subtract(scale(displacement,-stiffness),scale(velocity,damping));
}
export const leverForce=(load:number,loadArm:number,inputArm:number):number=>{
  if(!(inputArm>0))throw new RangeError("Input arm must be positive");
  return load*loadArm/inputArm;
};
export type RigidKind="box"|"ball";
export interface RigidEntity {body:RAPIER.RigidBody;kind:RigidKind;size:number}
let initialization:Promise<void>|undefined;
export async function initMechanics():Promise<void>{
  initialization??=RAPIER.init();
  await initialization;
}
/** Rapier owns body contacts and constraints. Terrain is a bounded, generated set of fixed voxel colliders. */
export class MechanicsWorld {
  readonly world: RAPIER.World;
  readonly bodies:RigidEntity[]=[];
  private readonly terrain=new Map<string,RAPIER.Collider>();
  private ticks=0;
  private readonly platforms=new Map<object,RAPIER.RigidBody>();
  private readonly staticMeshes=new Set<object>();
  constructor(gravity=22){this.world=new RAPIER.World({x:0,y:-gravity,z:0});}
  spawn(position:Vec3,kind:RigidKind="box",size=.8):RigidEntity {
    if(this.bodies.length>=64 || !(size>0&&size<=2))throw new RangeError("Rigid entity limit or size exceeded");
    const body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(position.x,position.y,position.z).setCcdEnabled(true));
    const half=size/2;
    const points=new Float32Array([-half,-half,-half, half,-half,-half, -half,half,-half, half,half,-half,
      -half,-half,half, half,-half,half, -half,half,half, half,half,half]);
    const shape=kind==="ball"?RAPIER.ColliderDesc.ball(half):convexHull(points);
    this.world.createCollider(shape.setDensity(2).setRestitution(.25).setFriction(.75),body);
    const entity={body,kind,size};this.bodies.push(entity);this.ticks=0;return entity;
  }
  anchor(position:Vec3):RAPIER.RigidBody {
    return this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x,position.y,position.z));
  }
  hinge(a:RAPIER.RigidBody,b:RAPIER.RigidBody,anchorA:Vec3,anchorB:Vec3,axis:Vec3):RAPIER.ImpulseJoint {
    return this.world.createImpulseJoint(RAPIER.JointData.revolute(anchorA,anchorB,axis),a,b,true);
  }
  spring(a:RAPIER.RigidBody,b:RAPIER.RigidBody,rest:number,stiffness:number,damping:number):RAPIER.ImpulseJoint {
    const zero={x:0,y:0,z:0};
    return this.world.createImpulseJoint(RAPIER.JointData.spring(rest,stiffness,damping,zero,zero),a,b,true);
  }
  addStaticMesh(key:object,geometry:{positions:Float32Array;indices:Uint32Array}):void{
    if(this.staticMeshes.has(key))return;
    this.world.createCollider(collisionMesh(geometry).setFriction(.9));this.staticMeshes.add(key);
  }
  movePlatform(key:object,position:Vec3,halfWidth:number):void{
    let body=this.platforms.get(key);
    if(!body){
      body=this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x,position.y,position.z));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(halfWidth,.15,halfWidth).setFriction(1),body);
      this.platforms.set(key,body);
    }
    body.setNextKinematicTranslation(position);
  }
  /** A hinge plus torque produces a mechanical lever. */
  lever(pivot:Vec3,position:Vec3,axis:Vec3):RigidEntity {
    const body=this.spawn(position,"box",1.4);
    this.hinge(this.anchor(pivot),body.body,{x:0,y:0,z:0},subtract(pivot,position),axis);
    return body;
  }
  syncTerrain(solid:SolidAt):void {
    const desired=new Set<string>();
    for(const {body} of this.bodies){
      const p=body.translation(), v=body.linvel();
      const x0=Math.round(p.x),y0=Math.round(p.y),z0=Math.round(p.z);
      const r=Math.min(8,3+Math.ceil(Math.hypot(v.x,v.y,v.z)/60));
      for(let x=x0-r;x<=x0+r;x++)for(let y=y0-r;y<=y0+r;y++)for(let z=z0-r;z<=z0+r;z++){
        if(!solid(x,y,z))continue;
        const k=`${x},${y},${z}`;desired.add(k);
        if(!this.terrain.has(k))this.terrain.set(k,this.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5).setTranslation(x,y,z).setFriction(.8)));
      }
    }
    for(const [k,c] of this.terrain)if(!desired.has(k)){this.world.removeCollider(c,false);this.terrain.delete(k);}
  }
  step(dt:number,solid:SolidAt,wind:Vec3={x:0,y:0,z:0}):void {
    if(this.ticks++%4===0)this.syncTerrain(solid);
    if(wind.x||wind.y||wind.z)for(const {body} of this.bodies)body.applyImpulse(scale(wind,body.mass()*dt*.15),true);
    this.world.timestep=dt;this.world.step();
  }
  resolvePlayer(player:PlayerState,solid:SolidAt){
    for(const {body,size} of this.bodies){
      const q=body.translation(),p=player.position;
      const half=size/2,dx=p.x-q.x,dz=p.z-q.z;
      const px=.3+half-Math.abs(dx),pz=.3+half-Math.abs(dz),up=q.y+half-(p.y-player.eyeHeight),down=p.y+.1-q.y+half;
      if(Math.min(px,pz,up,down)<=0)continue;
      const next={...p};const axis=Math.min(up,down)<Math.min(px,pz)?"y":px<pz?"x":"z";
      next[axis]+=axis==="y"?(up<down?up:-down):axis==="x"?(dx>=0?px:-px):(dz>=0?pz:-pz);
      if(overlapsSolid(next,solid,player.eyeHeight))continue;
      const impulse={x:0,y:0,z:0};impulse[axis]=player.velocity[axis]*.15;
      body.applyImpulse(impulse,true);player.position=next;player.velocity[axis]=body.linvel()[axis];
      if(axis==="y"&&up<down)player.grounded=true;
    }
  }
  dispose():void {this.world.free();this.bodies.length=0;this.terrain.clear();this.platforms.clear();this.staticMeshes.clear();}
}
