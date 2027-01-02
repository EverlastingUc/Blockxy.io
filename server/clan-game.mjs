// Persistent local clan gameplay. This module never accepts a client-supplied XP,
// balance, score, player position, block price or reward amount.
import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const day=86400000,week=7*day,season=28*day;
const limits={radius:8,height:12,blocks:512};
const prices={3:3,4:2,9:2,11:4,20:3};
const resources=[{x:4,y:1,z:4,id:14},{x:-4,y:1,z:-4,id:15},{x:4,y:1,z:-4,id:14},{x:-4,y:1,z:4,id:15}];
const missions=[{id:"gather-20",label:"Gather 20 resources",goal:20,credits:25},{id:"gather-60",label:"Gather 60 resources",goal:60,credits:60},{id:"gather-150",label:"Gather 150 resources",goal:150,credits:120}];
const tiers=[{goal:50,credits:20},{goal:150,credits:50},{goal:350,credits:100},{goal:700,credits:180}];
const manager=m=>["leader","co-leader"].includes(m.role);
const coord=p=>p&&["x","y","z"].every(k=>Number.isInteger(p[k]))&&Math.abs(p.x)<=limits.radius&&Math.abs(p.z)<=limits.radius&&p.y>=0&&p.y<=limits.height;
const key=p=>p.x+","+p.y+","+p.z;
const same=(p,q)=>p.x===q.x&&p.y===q.y&&p.z===q.z;
const spawn=()=>({x:0,y:1,z:0});
const phase=(n,d)=>Math.floor(n/d);
function data(clan,n){
  const initial={balance:0,ledger:[],blocks:[],nodes:{},revision:0,build:"members",lifetime:0,wins:0,losses:0,draws:0,
    week:{id:phase(n,week),gathered:0,claimed:[]},pass:{id:phase(n,season),xp:0,claimed:[]}};
  const g=clan.game??initial;
  if(g.week.id!==phase(n,week))g.week={id:phase(n,week),gathered:0,claimed:[]};
  if(g.pass.id!==phase(n,season))g.pass={id:phase(n,season),xp:0,claimed:[]};
  return g;
}
function ledger(g,amount,reason,actor,n){
  const next=g.balance+amount;
  if(!Number.isSafeInteger(next)||next<0||next>100000000)fail("Clan credit balance limit.",409);
  g.balance=next;g.ledger.unshift({id:randomUUID(),amount,reason,actor,at:n});g.ledger.length=Math.min(g.ledger.length,80);
}
function blockAt(g,p){
  if(!coord(p))return 0;
  if(p.y===0)return 1;
  const resource=resources.find(r=>same(r,p));
  if(resource)return resource.id;
  return g.blocks.find(b=>same(b,p))?.id??0;
}
function canStand(g,p){
  return coord(p)&&p.y>=1&&p.y<limits.height&&blockAt(g,{...p,y:p.y-1})!==0&&!blockAt(g,p)&&!blockAt(g,{...p,y:p.y+1});
}
function position(g,m){return m.basePosition&&canStand(g,m.basePosition)?m.basePosition:spawn();}
function view(g,m,n){
  return {position:position(g,m),revision:g.revision,balance:g.balance,blocks:g.blocks.map(({owner,...b})=>({...b,owned:owner===m.user})),nodes:resources.map(r=>({...r,readyAt:g.nodes[key(r)]??0})),now:n,limits,prices,editable:g.build==="members"||manager(m),build:g.build};
}
function near(g,m,p){
  const from=position(g,m),eye={x:from.x,y:from.y+1.12,z:from.z};
  if(Math.hypot(eye.x-p.x,eye.y-p.y,eye.z-p.z)>5)fail("Block is out of reach.",403);
  // Sample the eye-to-target segment, excluding the target itself. A solid
  // intervening cell blocks interaction, including protected resource nodes.
  const length=Math.hypot(eye.x-p.x,eye.y-p.y,eye.z-p.z);
  const steps=Math.ceil(length*12);
  for(let i=1;i<steps;i++){
    const a=i/steps,q={x:Math.round(eye.x+(p.x-eye.x)*a),y:Math.round(eye.y+(p.y-eye.y)*a),z:Math.round(eye.z+(p.z-eye.z)*a)};
    if(!same(p,q)&&blockAt(g,q))fail("Block is obstructed.",403);
  }
}
const active=(w,n)=>["accepted"].includes(w.status)||w.status==="pending"&&w.expires>n;
function warsFor(db,c,n){return (db.clanWars??[]).filter(w=>w.clans.includes(c.id)).map(w=>({id:w.id,clans:w.clans,names:w.names,created:w.created,expires:w.expires,scores:w.scores,status:w.status==="pending"&&w.expires<=n?"expired":w.status})).sort((a,b)=>b.created-a.created);}
export function clanGameAction({db,mutate,me,op,input,now}){
  const n=now(),clan=(db.clans??[]).find(c=>c.members.some(m=>m.user===me.id));
  if(!clan)fail("Join a clan first.",403);
  const member=clan.members.find(m=>m.user===me.id);
  const g=data({...clan,game:clan.game?JSON.parse(JSON.stringify(clan.game)):undefined},n);
  if(op==="clan-base-state")return view(g,member,n);
  if(op==="clan-game-state")return {balance:g.balance,ledger:g.ledger,week:{...g.week,ends:(g.week.id+1)*week,missions},pass:{...g.pass,ends:(g.pass.id+1)*season,tiers},stats:{gathered:g.lifetime,wins:g.wins,losses:g.losses,draws:g.draws},wars:warsFor(db,clan,n),build:g.build,leaderboard:(db.clans??[]).map(c=>({id:c.id,name:c.name,tag:c.tag,xp:c.xp,wins:c.game?.wins??0,gathered:c.game?.lifetime??0}))};
  return mutate(d=>{
    const c=d.clans.find(c=>c.id===clan.id),m=c.members.find(m=>m.user===me.id),user=d.users.find(u=>u.id===me.id);
    const g=c.game=data(c,n);
    const manage=()=>{if(!manager(m))fail("Clan leader or co-leader required.",403);};
    const building=()=>{if(g.build!=="members"&&!manager(m))fail("Building permission required.",403);};
    const target=()=>{if(!coord(input.position))fail("Invalid block coordinates.");return {x:input.position.x,y:input.position.y,z:input.position.z};};
    const edit=()=>{if(input.revision!==g.revision)fail("Base changed. Refresh and try again.",409);if(n-(m.lastEdit??-Infinity)<250)fail("Building too quickly.",429);m.lastEdit=n;};
    switch(op){
      case "clan-base-config":manage();if(!["members","managers"].includes(input.build))fail("Invalid building permission.");g.build=input.build;break;
      case "clan-base-move":{
        const {dx,dz}=input;if(!Number.isInteger(dx)||!Number.isInteger(dz)||Math.abs(dx)+Math.abs(dz)!==1)fail("Invalid movement.");
        if(n-(m.lastMove??-Infinity)<200)fail("Moving too quickly.",429);
        const p=position(g,m),dest={x:p.x+dx,y:p.y,z:p.z+dz};
        if(!coord(dest))fail("Base boundary.",409);
        let next;
        if(canStand(g,dest))next=dest;
        else if(blockAt(g,dest)&&!blockAt(g,{...p,y:p.y+2})&&canStand(g,{...dest,y:dest.y+1}))next={...dest,y:dest.y+1};
        else if(!blockAt(g,dest)&&!blockAt(g,{...dest,y:dest.y+1})){
          for(let y=dest.y-1;y>=1;y--){if(blockAt(g,{...dest,y}))break;if(canStand(g,{...dest,y})){next={...dest,y};break;}}
        }
        if(!next)fail("Path blocked.",409);
        m.basePosition=next;m.lastMove=n;break;
      }
      case "clan-base-spawn":m.basePosition=spawn();break;
      case "clan-base-mine":{
        const p=target();near(g,m,p);const r=resources.find(r=>same(r,p));if(!r)fail("Choose a resource block.");
        if((g.nodes[key(p)]??0)>n)fail("Resource is regenerating.",409);
        const quota=user.clanGatherDay?.id===phase(n,day)?user.clanGatherDay:{id:phase(n,day),count:0,last:-100000};
        if(quota.count>=100||n-quota.last<3000)fail("Gathering limit reached. Try later.",429);
        quota.count++;quota.last=n;user.clanGatherDay=quota;g.nodes[key(p)]=n+12000;
        g.lifetime++;g.week.gathered++;g.pass.xp+=5;c.xp+=5;m.contribution+=5;ledger(g,5,"Resource gathered",me.id,n);break;
      }
      case "clan-base-place":{
        building();edit();const p=target();near(g,m,p);
        if(!Object.hasOwn(prices,input.block)||typeof input.block!=="number"||p.y<1||Math.abs(p.x)<=1&&Math.abs(p.z)<=1||blockAt(g,p))fail("Cannot place that block.",409);
        if(g.blocks.length>=limits.blocks)fail("Base block limit reached.",409);
        if(![{x:1,y:0,z:0},{x:-1,y:0,z:0},{x:0,y:1,z:0},{x:0,y:-1,z:0},{x:0,y:0,z:1},{x:0,y:0,z:-1}].some(v=>blockAt(g,{x:p.x+v.x,y:p.y+v.y,z:p.z+v.z})))fail("Block must touch another block.");
        if(c.members.some(member=>{const pos=position(g,member);return same(p,pos)||same(p,{...pos,y:pos.y+1});}))fail("Player occupies that space.",409);
        ledger(g,-prices[input.block],"Placed block",me.id,n);g.blocks.push({...p,id:input.block,owner:me.id});g.revision++;break;
      }
      case "clan-base-break":{
        building();edit();const p=target();near(g,m,p);const b=g.blocks.find(b=>same(b,p));
        if(!b||b.owner!==me.id&&!manager(m))fail("Cannot remove this block.",403);
        if(c.members.some(member=>same(p,{...position(g,member),y:position(g,member).y-1})))fail("Block supports a player.",409);
        g.blocks=g.blocks.filter(x=>x!==b);g.revision++;break;
      }
      case "clan-mission-claim":{
        manage();const mission=missions.find(x=>x.id===input.id);
        if(input.period!==g.week.id||!mission||g.week.gathered<mission.goal||g.week.claimed.includes(mission.id))fail("Mission reward unavailable.",409);
        g.week.claimed.push(mission.id);ledger(g,mission.credits,"Weekly mission",me.id,n);break;
      }
      case "clan-pass-claim":{
        manage();const tier=tiers[input.tier];
        if(input.period!==g.pass.id||!Number.isInteger(input.tier)||!tier||g.pass.xp<tier.goal||g.pass.claimed.includes(input.tier))fail("Pass reward unavailable.",409);
        g.pass.claimed.push(input.tier);ledger(g,tier.credits,"Clan pass",me.id,n);break;
      }
      case "clan-war-challenge":{
        manage();d.clanWars??=[];const opponent=d.clans.find(x=>x.id===input.id&&x!==c);
        if(!opponent||opponent.members.length<2||c.members.length<2)fail("Both clans need at least two members.",409);
        if(d.clanWars.some(w=>active(w,n)&&w.clans.some(id=>id===c.id||id===opponent.id)))fail("A clan already has an active challenge.",409);
        if(d.clanWars.length>=200)fail("War history capacity reached.",409);
        d.clanWars.push({id:randomUUID(),clans:[c.id,opponent.id],names:[c.name,opponent.name],status:"pending",created:n,expires:n+day});break;
      }
      case "clan-war-accept":case "clan-war-decline":case "clan-war-cancel":{
        manage();const w=(d.clanWars??[]).find(w=>w.id===input.id&&w.clans.includes(c.id));
        if(!w||w.status!=="pending"||w.expires<=n||(op==="clan-war-cancel"?w.clans[0]!==c.id:w.clans[1]!==c.id))fail("Challenge unavailable.",409);
        if(op==="clan-war-accept"&&w.clans.some(id=>(d.clans.find(x=>x.id===id)?.members.length??0)<2))fail("Both clans need at least two members.",409);
        w.status=op==="clan-war-accept"?"accepted":op==="clan-war-decline"?"declined":"cancelled";w.updated=n;break;
      }
      default:fail("Unknown clan gameplay action.",404);
    }
    return op.startsWith("clan-base-")?view(g,m,n):{ok:true};
  });
}
// Internal trusted game-service boundary only. A future multiplayer match
// service must call this after verifying the actual match; no player endpoint.
export function clanGameAdmin({mutate,op,input,now}){
  return mutate(d=>{
    const n=now(),w=(d.clanWars??[]).find(w=>w.id===input.id);
    if(!w||w.status!=="accepted")fail("War unavailable.",409);
    if(op==="clan-war-admin-cancel"){w.status="cancelled";w.updated=n;return {ok:true};}
    if(op!=="clan-war-admin-result")fail("Unknown war action.",404);
    if(typeof input.receipt!=="string"||!/^[-a-zA-Z0-9_]{12,80}$/.test(input.receipt)||d.clanWars.some(x=>x.receipt===input.receipt)||!Array.isArray(input.scores)||input.scores.length!==2||input.scores.some(x=>!Number.isSafeInteger(x)||x<0||x>100000))fail("Invalid or duplicate verified match receipt.");
    const clans=w.clans.map(id=>d.clans.find(c=>c.id===id));if(clans.some(c=>!c))fail("Clan unavailable.",409);
    w.status="completed";w.scores=input.scores;w.receipt=input.receipt;w.updated=n;
    const winner=input.scores[0]===input.scores[1]?-1:input.scores[0]>input.scores[1]?0:1;
    clans.forEach((c,i)=>{const g=c.game=data(c,n);if(winner===i){g.wins++;c.xp+=50;ledger(g,50,"Verified war win", "match-service",n);}else if(winner===-1){g.draws++;c.xp+=10;}else g.losses++;});
    return {ok:true};
  });
}
