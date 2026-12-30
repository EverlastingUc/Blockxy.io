import * as THREE from "three";
import { ShallowFluid } from "./fluids";
import { ConstraintBody,gearSpeed,pulley,stress,strain,structuralCollapse } from "./structures";
import { atmosphericPressure, blastImpulse, exchangeHeat, lightningPath, sedimentStep, seismicMotion, thermalStep,type ThermalCell } from "./environment";
import { airForce,echoDelay,indirectLight,lensDeflection,lorentzForce,orbitStep,properTime,rayleigh,refract,relativisticMomentum,resonance,seriesCircuit,tidalAcceleration,transmittance,type GravityBody } from "./fields";
import { deformMesh,fractureMesh,simplifyMesh,lodLevel,skinWeights,type TriangleMesh } from "../../geometry/advanced";
import { add,length,scale,subtract,type Vec3 } from "../kinematics";

export const LAB_NAMES=["Fluid tank","Constraints & structures","Thermal & terrain","Optics & acoustics","Gravity & fields","Advanced geometry"] as const;
const v=(x=0,y=0,z=0)=>({x,y,z});
function geometry(data:TriangleMesh):THREE.BufferGeometry{
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(data.positions,3));
  g.setIndex(new THREE.BufferAttribute(data.indices,1));g.computeVertexNormals();return g;
}
function dataOf(g:THREE.BufferGeometry):TriangleMesh{return {positions:Float32Array.from(g.attributes.position.array),indices:Uint32Array.from(g.index!.array)};}
export class HardLab {
  readonly group=new THREE.Group();
  private time=0;
  private tick:(dt:number)=>void=()=>{};
  private trigger:()=>void=()=>{};
  private read:()=>string=()=>"";
  private level=0;
  constructor(readonly scene:THREE.Scene,readonly mode:number,origin:Vec3,readonly sound:(p:Vec3,velocity?:Vec3)=>void){
    this.group.position.copy(origin);scene.add(this.group);
    this.box(v(0,-.14,0),v(5.5,.2,4.5),0x35465b);
    switch(mode){case 0:this.fluid();break;case 1:this.structures();break;case 2:this.terrain();break;case 3:this.optics();break;case 4:this.fields();break;case 5:this.meshes();break;}
  }
  get name():string{return LAB_NAMES[this.mode];}
  get status():string{return this.name+" · "+this.read();}
  step(dt:number,eye:Vec3):void{this.time+=dt;this.tick(dt);if(this.mode===5)this.updateLOD(eye);}
  action():void{this.trigger();}
  dispose():void{
    this.group.traverse(obj=>{
      if(obj instanceof THREE.Mesh||obj instanceof THREE.Line||obj instanceof THREE.Points){
        obj.geometry.dispose();const materials=Array.isArray(obj.material)?obj.material:[obj.material];for(const material of materials)material.dispose();
        if(obj instanceof THREE.SkinnedMesh)obj.skeleton.dispose();
      }
    });this.scene.remove(this.group);
  }
  private box(p:Vec3,size:Vec3,color:number):THREE.Mesh{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(size.x,size.y,size.z),new THREE.MeshStandardMaterial({color,roughness:.55}));
    mesh.position.copy(p);this.group.add(mesh);return mesh;
  }
  private gear(p:Vec3,teeth:number,radius:number,color:number):THREE.Mesh{
    const shape=new THREE.Shape();
    for(let i=0;i<teeth*4;i++){
      const angle=i*Math.PI*2/(teeth*4),r=radius*(i%4===1||i%4===2?1:.80);
      if(i===0)shape.moveTo(Math.cos(angle)*r,Math.sin(angle)*r);else shape.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    shape.closePath();
    const hole=new THREE.Path();hole.absarc(0,0,radius*.25,0,Math.PI*2,true);shape.holes.push(hole);
    const g=new THREE.ExtrudeGeometry(shape,{depth:.14,bevelEnabled:false,curveSegments:12});g.translate(0,0,-.07);
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,metalness:.4,roughness:.5}));m.position.copy(p);this.group.add(m);return m;
  }
  private sphere(p:Vec3,r:number,color:number):THREE.Mesh{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,16,10),new THREE.MeshStandardMaterial({color,roughness:.4}));
    mesh.position.copy(p);this.group.add(mesh);return mesh;
  }
  private line(points:Vec3[],color:number):THREE.Line{
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x,p.y,p.z))),new THREE.LineBasicMaterial({color}));
    this.group.add(line);return line;
  }
  private updateLine(line:THREE.Line,points:Vec3[]):void{
    const a=line.geometry.attributes.position;for(let i=0;i<points.length;i++)a.setXYZ(i,points[i].x,points[i].y,points[i].z);a.needsUpdate=true;line.geometry.computeBoundingSphere();
  }
  private fluid():void{
    const n=12,fluid=new ShallowFluid(n,n,{gravity:9.81,density:1000,viscosity:1.4,shearExponent:.65,tension:.12,evaporation:.0003,turbulence:.14});
    const cells:THREE.Mesh[]=[];
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const i=z*n+x;fluid.depth[i]=.25+(x<4?.7:0);fluid.bed[i]=z===0?.1:0;
      cells.push(this.box(v((x-5.5)*.31,0,(z-5.5)*.31),v(.3,1,.3),0x318bcd));
    }
    const float=this.box(v(0,1,0),v(.56,.28,.56),0xe6bc60);
    let immersed=false;
    this.trigger=()=>{immersed=!immersed;for(const i of [65,66,77,78])fluid.displace(i,immersed?.32:0);};
    this.tick=dt=>{fluid.step(dt);cells.forEach((c,i)=>{c.scale.y=Math.max(.001,fluid.depth[i]);c.position.y=fluid.bed[i]+fluid.depth[i]/2;});float.position.y=fluid.surface(65)+(immersed?-.12:.25);};
    this.read=()=>`volume ${fluid.volume().toFixed(2)} | pressure ${Math.round(fluid.pressure(65))} Pa | lost ${fluid.evaporated.toFixed(3)}`;
  }
  private structures():void{
    const body=new ConstraintBody(),nodes:THREE.Mesh[]=[];
    const add=(p:Vec3,fixed=false)=>{const id=body.add(p,fixed?0:1);nodes.push(this.sphere(p,.055,fixed?0xe8c063:0xb7d5e9));return id;};
    // Cloth, braced soft body, articulated ragdoll and suspended rope.
    for(let y=0;y<5;y++)for(let x=0;x<6;x++){
      const i=add(v(-2+x*.28,2.5-y*.28,-.8),y===0&&(x===0||x===5));
      if(x)body.connect(i-1,i,.9,.4,1.4);if(y)body.connect(i-6,i,.9,.4,1.4);
      if(x&&y)body.connect(i-7,i,.6,.5,1.5);
    }
    const rope=body.particles.length;
    for(let i=0;i<8;i++){const id=add(v(.2,2.6-i*.22,-.6),i===0);if(i)body.connect(id-1,id,1,.65,2);}
    const soft=body.particles.length;
    for(let i=0;i<8;i++)add(v(.9+(i&1)*.5,.8+((i>>1)&1)*.5,-1+((i>>2)&1)*.5));
    for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)body.connect(soft+i,soft+j,.25,.45,1.5);
    const rag=body.particles.length;
    for(const p of [v(1.3,2.5,.8),v(1.3,2.1,.8),v(.9,2,.8),v(1.7,2,.8),v(1.05,1.55,.8),v(1.55,1.55,.8)])add(p);
    for(const [a,b] of [[0,1],[1,2],[1,3],[1,4],[1,5],[2,3],[4,5]])body.connect(rag+a,rag+b,.95,.5,2);
    const lines=body.bonds.map(b=>this.line([body.particles[b.a].position,body.particles[b.b].position],0x79b9dc));
    const gears=[this.gear(v(-1,.6,1),12,.42,0xd3a45e),this.gear(v(-.37,.6,1),8,.28,0xb2b9c3)];
    const wheel=this.gear(v(.55,2.25,1.65),16,.21,0xb8c3cc);
    const counter=this.box(v(.34,1.3,1.65),v(.23,.28,.23),0xb4c9d9),load=this.box(v(.76,1.3,1.65),v(.28,.34,.28),0xd8ad64);
    const cable=this.line([counter.position,v(.34,2.25,1.65),v(.55,2.46,1.65),v(.76,2.25,1.65),load.position],0xc8d4df);
    const support=[this.box(v(-2,.25,1.5),v(.4,.5,.4),0x9eaaad),this.box(v(-2,.75,1.5),v(.4,.5,.4),0xa9b3b7),this.box(v(-2,1.25,1.5),v(.4,.5,.4),0xdf9367)];
    let failed=false;const ideal=pulley(20,2,.5);
    let pulleyDirection=1,pulleyTravel=0;
    this.trigger=()=>{body.particles[rope+7].position.x+=1.7;body.particles[12].position.z+=1.5;failed=structuralCollapse([
      {id:"anchor",mass:1,capacity:99,anchored:true,neighbors:["column"]},{id:"column",mass:2,capacity:3,anchored:false,neighbors:["top","anchor"]},{id:"top",mass:4,capacity:10,anchored:false,neighbors:["column"]},
    ]).length>0;pulleyDirection*=-1;};
    this.tick=dt=>{
      body.step(dt,v(Math.sin(this.time*2)*1.4,-9.81,.2),.1);
      nodes.forEach((n,i)=>n.position.copy(body.particles[i].position));
      lines.forEach((line,i)=>{const b=body.bonds[i];line.visible=!b.broken;this.updateLine(line,[body.particles[b.a].position,body.particles[b.b].position]);});
      gears[0].rotation.z+=dt;gears[1].rotation.z+=gearSpeed(1,12,8)*dt;
      pulleyTravel=Math.max(-.55,Math.min(.55,pulleyTravel+dt*.45*pulleyDirection));
      if(Math.abs(pulleyTravel)>=.55)pulleyDirection*=-1;
      counter.position.y=1.3+pulleyTravel;load.position.y=1.3-pulleyTravel;wheel.rotation.z=-pulleyTravel/.21;
      this.updateLine(cable,[counter.position,v(.34,2.25,1.65),v(.55,2.46,1.65),v(.76,2.25,1.65),load.position]);
      if(failed){support[1].visible=false;support[2].position.y=Math.max(.25,support[2].position.y-dt*2);support[2].rotation.z+=dt;}
    };
    this.read=()=>{
      const b=body.bonds[0],deformation=strain(length(subtract(body.particles[b.a].position,body.particles[b.b].position)),b.rest);
      return `bonds ${body.bonds.filter(b=>!b.broken).length}/${body.bonds.length} | stress ${stress(Math.abs(deformation)*20,.05).toFixed(1)} | pulley ${ideal.effort} N | ${failed?"collapse":"supported"}`;
    };
  }
  private terrain():void{
    const n=10,heights=Float64Array.from({length:n*n},(_,i)=>Math.max(.1,1.8-Math.hypot(i%n-3,Math.floor(i/n)-4)*.33));
    const rain=new Float64Array(n*n);rain.fill(.1);
    const blocks=Array.from(heights,(_,i)=>this.box(v((i%n-4.5)*.35,0,(Math.floor(i/n)-4.5)*.35),v(.34,1,.34),0xa7b98c));
    const thermal:ThermalCell[]=Array.from({length:8},(_,i)=>({temperature:i===0?850:295,capacity:25,conductivity:3,fuel:i===0?1:0}));
    const heat=thermal.map((_,i)=>this.box(v(-1.75+i*.5,.3,1.85),v(.42,.45,.32),0xffffff));
    const lightning=this.line(lightningPath(v(0,4,0),v(0,.2,0),42),0xeaf5ff);lightning.visible=false;
    let age=10,acc=0;
    this.trigger=()=>{age=0;rain.fill(.6);thermal[0].temperature=850;thermal[0].fuel=1;this.sound(this.group.position);};
    this.tick=dt=>{age+=dt;acc+=dt;if(acc>.11){acc=0;sedimentStep(heights,n,rain,.25,.09);}
      for(let i=1;i<thermal.length;i++)exchangeHeat(thermal[i-1],thermal[i],dt,i%2===0?1.5:0);
      thermal.forEach((c,i)=>{thermalStep(c,295,dt);(heat[i].material as THREE.MeshStandardMaterial).color.setHSL(Math.max(0,.63-(c.temperature-295)/950),.78,.52);});
      blocks.forEach((b,i)=>{b.scale.y=heights[i];b.position.y=heights[i]/2+seismicMotion(i%n,age,.15)+blastImpulse(v(0,0,0),b.position,2,1).y*Math.max(0,1-age);});
      lightning.visible=age<.18;
    };
    this.read=()=>`heat ${Math.round(thermal[0].temperature)} K | pressure ${Math.round(atmosphericPressure(this.group.position.y))} Pa`;
  }
  private optics():void{
    const incident=v(.65,-.76,0),direction=refract(incident,v(0,1,0),1,1.333)!;
    const glass=this.box(v(0,.6,0),v(2.5,1.2,.8),0x66b4d5);
    (glass.material as THREE.MeshStandardMaterial).transparent=true;(glass.material as THREE.MeshStandardMaterial).opacity=.34;
    this.line([v(-1.7,2.6,0),v(-.5,1.2,0),v(-.5+direction.x*1.4,1.2+direction.y*1.4,0)],0xffda62);
    const light=new THREE.PointLight(0xffdf96,12,5);light.position.set(-1.2,1.65,-.7);this.group.add(light);
    // Layered transparent cone approximates a visible beam, not ray-marched participating media.
    for(let i=0;i<4;i++){
      const cone=new THREE.Mesh(new THREE.ConeGeometry(.55-i*.1,1.5,24,1,true),new THREE.MeshBasicMaterial({color:0xffdf96,transparent:true,opacity:transmittance(i*.4,.6)*.045,depthWrite:false,side:THREE.DoubleSide}));
      cone.position.set(-1.2,.9,-.7);this.group.add(cone);
    }
    const dots=Array.from({length:28},(_,i)=>this.sphere(v(-1.5+(i%7)*.5,.3+Math.floor(i/7)*.4,-1.2),.05,0xffffff));
    dots.forEach((d,i)=>{const m=d.material as THREE.MeshStandardMaterial;m.color.setRGB(transmittance(i/10,.15)*.6,transmittance(i/10,.25)*.7,Math.min(1,rayleigh(475)*.5));m.emissive.copy(m.color).multiplyScalar(indirectLight([.5,.7,.3],.5));});
    const source=this.sphere(v(1,.5,1),.2,0xf0ae60);const ring=this.line(Array.from({length:33},(_,i)=>v(Math.cos(i*Math.PI/16),0,Math.sin(i*Math.PI/16))),0x86dbe5);
    let age=10;
    this.trigger=()=>{this.sound(this.group.position.clone().add(source.position),v(1.4*Math.cos(this.time*2),0,0));age=0;};
    this.tick=dt=>{age+=dt;source.position.x=1+Math.sin(this.time*2)*.7;ring.position.copy(source.position);ring.scale.setScalar(Math.min(3,age*3));ring.visible=age<1;light.intensity=8+Math.sin(this.time*3)*2*resonance(.9,1,.4);};
    this.read=()=>`refraction | echo ${(echoDelay(15)*1000).toFixed(0)} ms | scattering`;
  }
  private fields():void{
    const bodies:GravityBody[]=[{mass:15,position:v(),velocity:v()},{mass:.03,position:v(1.35,0,0),velocity:v(0,0,3.3)},{mass:.02,position:v(-1.8,0,0),velocity:v(0,0,-2.9)}];
    const meshes=bodies.map((b,i)=>this.sphere(b.position,i===0?.26:.105,i===0?0xffba60:0x83bfdf));
    const wing=this.box(v(0,1.3,1.3),v(.8,.12,.45),0x94a7bc);
    const charge=this.sphere(v(1,1.2,-1.4),.12,0xe87e9b);
    let chargeVelocity=v(.65,0,0);
    const resistor:ThermalCell={temperature:295,capacity:10,conductivity:1,fuel:0};
    const tidal=this.line([v(1,.85,0),v(1,.85,0)],0xe8d3ad);
    const circuit=seriesCircuit(12,[4,8]),lamp=this.sphere(v(-1.6,1.2,1.3),.2,0xe7b86a);
    (lamp.material as THREE.MeshStandardMaterial).emissive.setHex(0xffab44);
    const lens=this.line([v(-2,1.7,-1.5),v(0,1.7,-1.5),v(2,1.7,-1.5+lensDeflection(1,.7,.08,1))],0xb8e5ff);
    let voltage=true;this.trigger=()=>{voltage=!voltage;bodies[1].velocity.z*=1.08;lens.visible=voltage;};
    this.tick=dt=>{orbitStep(bodies,dt*.65);meshes.forEach((m,i)=>{m.position.copy(bodies[i].position);m.position.y+=.85;});
      wing.position.y=1.1+airForce(1.2,3,.5,.8)*.1+Math.sin(this.time)*.08;
      const force=lorentzForce(1,chargeVelocity,v(),v(0,1,0));
      // Rotation-only magnetic acceleration: normalize to prevent Euler energy drift.
      const speed=length(chargeVelocity),next=add(chargeVelocity,scale(force,dt));
      chargeVelocity=scale(next,speed/Math.max(.0001,length(next)));charge.position.copy(add(charge.position,scale(chargeVelocity,dt)));
      const differential=tidalAcceleration(bodies[1].position,add(bodies[1].position,v(.15)),bodies);
      this.updateLine(tidal,[add(bodies[1].position,v(0,.85)),add(add(bodies[1].position,v(0,.85)),scale(differential,.015))]);
      resistor.temperature+=(voltage?circuit.power[1]*dt/resistor.capacity:0);thermalStep(resistor,295,dt);
      (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity=voltage?circuit.power[1]/8:0;
    };
    this.read=()=>`orbit | ${voltage?circuit.current:0} A | ${resistor.temperature.toFixed(1)} K | τ ${properTime(this.time,.6,1).toFixed(2)} s | p ${relativisticMomentum(1,.6,1).toFixed(2)}`;
  }
  private lodMeshes:THREE.Mesh[]=[];
  private updateLOD(eye:Vec3):void{
    const distance=this.group.position.distanceTo(new THREE.Vector3(eye.x,eye.y,eye.z));
    this.level=lodLevel(distance,[7,13],this.level);this.lodMeshes.forEach((m,i)=>m.visible=i===this.level);
  }
  private meshes():void{
    const raw=new THREE.IcosahedronGeometry(.7,3);
    // IcosahedronGeometry is non-indexed: explicitly assign sequential triangle indices.
    const original={positions:Float32Array.from(raw.attributes.position.array),indices:Uint32Array.from({length:raw.attributes.position.count},(_,i)=>i)};raw.dispose();
    const variants=[original,simplifyMesh(original,.16),simplifyMesh(original,.3)];
    this.lodMeshes=variants.map(data=>{const m=new THREE.Mesh(geometry(data),new THREE.MeshStandardMaterial({color:0x75bca8,flatShading:true}));m.position.set(-1.5,1,0);this.group.add(m);return m;});
    const base=new THREE.CylinderGeometry(.23,.28,1.6,12,12);base.translate(0,.8,0);
    const indices:number[]=[],weights:number[]=[];for(let i=0;i<base.attributes.position.count;i++){indices.push(0,1,0,0);weights.push(...skinWeights(base.attributes.position.getY(i),.8,.45),0,0);}
    base.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(indices,4));base.setAttribute("skinWeight",new THREE.Float32BufferAttribute(weights,4));
    const root=new THREE.Bone(),upper=new THREE.Bone();upper.position.y=.8;root.add(upper);
    const rig=new THREE.SkinnedMesh(base,new THREE.MeshStandardMaterial({color:0xdeb47d}));rig.add(root);rig.bind(new THREE.Skeleton([root,upper]));rig.position.set(0,.2,0);this.group.add(rig);
    const deformSource=new THREE.SphereGeometry(.55,20,12),deformData=dataOf(deformSource);deformSource.dispose();
    const deform=new THREE.Mesh(geometry(deformData),new THREE.MeshStandardMaterial({color:0x709edd}));deform.position.set(1.5,1,0);this.group.add(deform);
    const fragments=fractureMesh(deformData,[v(-1,0,0),v(1,0,0),v(0,1,0),v(0,-1,0)]).map((data,i)=>{
      const mesh=new THREE.Mesh(geometry(data),new THREE.MeshStandardMaterial({color:0xe4a36b,side:THREE.DoubleSide,flatShading:true}));mesh.position.set(.9,.8,1.4);mesh.rotation.y=i*.02;this.group.add(mesh);return mesh;
    });
    let burst=0,fractured=false;
    this.trigger=()=>{fractured=!fractured;burst=0;};
    this.tick=dt=>{upper.rotation.z=Math.sin(this.time*2)*.75;
      const shape=deformMesh(deformData,p=>v(p.x*(1+.2*Math.sin(this.time*3+p.y*4)),p.y,p.z));
      (deform.geometry.attributes.position.array as Float32Array).set(shape.positions);deform.geometry.attributes.position.needsUpdate=true;deform.geometry.computeVertexNormals();
      if(fractured)burst=Math.min(1,burst+dt);
      fragments.forEach((m,i)=>m.position.set(.9+Math.cos(i*Math.PI/2)*burst,.8+Math.sin(i*Math.PI/2)*burst,1.4+i*.1*burst));
    };
    this.read=()=>`LOD ${this.level} · ${variants[this.level].indices.length/3} triangles | skinned / deformed / fractured`;
  }
}
