import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const text=(value,max,required=true)=>{if(typeof value!=="string"||value.length>max||required&&!value.trim())fail("Invalid text.");return value.trim();};
const cap=(items,max)=>{if(items.length>=max)fail("Limit reached.",409);};
const icons=["shield","mountain","star","tree","flame","wave"];
const joins=["open","request","invite"];
const roles=["leader","co-leader","member"];
const id=()=>randomUUID();
const level=xp=>1+Math.floor(Math.sqrt(xp/1000));
const summary=c=>({id:c.id,name:c.name,tag:c.tag,description:c.description,icon:c.icon,joining:c.joining,members:c.members.length,xp:c.xp,level:level(c.xp),wins:c.game?.wins??0,gathered:c.game?.lifetime??0});
const manager=m=>m&&["leader","co-leader"].includes(m.role);
const channelVisible=(ch,m)=>manager(m)||ch.view.includes(m.role)||m.roles.some(r=>ch.view.includes(r));
const channelWritable=(ch,m)=>manager(m)||ch.send.includes(m.role)||m.roles.some(r=>ch.send.includes(r));
export function clanAction({db,mutate,me,op,input,now,publicUser,blocked}){
  const clans=db.clans??[];
  const mine=clans.find(c=>c.members.some(m=>m.user===me.id));
  const member=mine?.members.find(m=>m.user===me.id);
  const lookup=user=>db.users.find(u=>u.id===user);
  if(op==="clan-state"){
    const invitations=clans.filter(c=>c.invites.includes(me.id)).map(summary);
    const directory=clans.filter(c=>c.id!==mine?.id).map(c=>({...summary(c),requested:c.requests.includes(me.id)}));
    const clan=mine&&{...summary(mine),rules:mine.rules,role:member.role,roles:mine.roles,
      roster:mine.members.map(m=>({...m,user:publicUser(lookup(m.user))})),
      channels:mine.channels.filter(ch=>channelVisible(ch,member)).map(ch=>({id:ch.id,name:ch.name,view:ch.view,send:ch.send,writable:channelWritable(ch,member),messages:ch.messages.filter(msg=>!blocked(db,me.id,msg.from)).map(msg=>({...msg,sender:publicUser(lookup(msg.from))}))})),
      requests:manager(member)?mine.requests.map(uid=>publicUser(lookup(uid))):[],
      invites:manager(member)?mine.invites.map(uid=>publicUser(lookup(uid))):[]};
    return {clan:clan??null,directory,invitations,leaderboard:clans.map(summary).sort((a,b)=>b.xp-a.xp||a.name.localeCompare(b.name)),icons};
  }
  return mutate(d=>{
    d.clans??=[];
    const c=d.clans.find(c=>c.members.some(m=>m.user===me.id));
    const m=c?.members.find(m=>m.user===me.id);
    const other=d.clans.find(c=>c.id===input.id);
    const requireClan=()=>{if(!c)fail("Join a clan first.",403);};
    const requireManager=()=>{requireClan();if(!manager(m))fail("Clan leader or co-leader required.",403);};
    const identity=(v,existing)=>{
      const name=text(v.name,32),rawTag=text(v.tag,3),tag=rawTag.toUpperCase(),description=text(v.description,300,false);
      if(name.length<3||!/^[A-Za-z0-9]{3}$/.test(rawTag)||!icons.includes(v.icon)||!joins.includes(v.joining))fail("Invalid clan name, tag, icon or joining type.");
      if(d.clans.some(x=>x!==existing&&(x.tag===tag||x.name.toLowerCase()===name.toLowerCase())))fail("Clan name or tag already used.",409);
      return {name,tag,description,icon:v.icon,joining:v.joining};
    };
    const join=(clan,uid)=>{
      if(d.clans.some(x=>x.members.some(p=>p.user===uid)))fail("Player already belongs to a clan.",409);
      cap(clan.members,50);clan.members.push({user:uid,role:"member",roles:[],contribution:0,joined:now()});
      for(const x of d.clans){x.requests=x.requests.filter(p=>p!==uid);x.invites=x.invites.filter(p=>p!==uid);}
    };
    switch(op){
      case "clan-create":{
        if(c)fail("Leave your clan first.",409);cap(d.clans,200);
        const details=identity(input);
        for(const x of d.clans){x.requests=x.requests.filter(p=>p!==me.id);x.invites=x.invites.filter(p=>p!==me.id);}
        d.clans.push({id:id(),...details,rules:"",xp:0,members:[{user:me.id,role:"leader",roles:[],contribution:0,joined:now()}],roles:[],requests:[],invites:[],channels:[{id:id(),name:"general",view:["member","co-leader","leader"],send:["member","co-leader","leader"],messages:[]}]});break;
      }
      case "clan-update":requireManager();Object.assign(c,identity(input,c),{rules:text(input.rules,2000,false)});break;
      case "clan-join":
        if(!other||c)fail("Clan unavailable.",409);
        if(other.invites.includes(me.id)||other.joining==="open")join(other,me.id);
        else if(other.joining==="request"){if(!other.requests.includes(me.id)){cap(other.requests,100);other.requests.push(me.id);}}
        else fail("Invitation required.",403);break;
      case "clan-cancel":if(!other)fail("Clan unavailable.",404);other.requests=other.requests.filter(uid=>uid!==me.id);other.invites=other.invites.filter(uid=>uid!==me.id);break;
      case "clan-invite":requireManager();if(!lookup(input.target)||blocked(d,me.id,input.target)||d.clans.some(x=>x.members.some(p=>p.user===input.target)))fail("Player unavailable.",404);if(!c.invites.includes(input.target)){cap(c.invites,100);c.invites.push(input.target);}break;
      case "clan-accept":case "clan-decline":
        requireManager();if(!c.requests.includes(input.target))fail("Request unavailable.",404);
        if(op==="clan-accept")join(c,input.target);else c.requests=c.requests.filter(p=>p!==input.target);break;
      case "clan-leave":
        requireClan();if(m.role==="leader"&&c.members.length>1)fail("Transfer leadership before leaving.",409);
        if(c.members.length===1){d.clans=d.clans.filter(x=>x!==c);for(const w of d.clanWars??[])if(w.clans.includes(c.id)&&["pending","accepted"].includes(w.status)){w.status="cancelled";w.updated=now();}}else c.members=c.members.filter(p=>p!==m);break;
      case "clan-member-role":case "clan-transfer":case "clan-kick":{
        requireManager();const target=c.members.find(p=>p.user===input.target);
        if(!target||target===m||target.role==="leader")fail("Member unavailable.",404);
        if(op==="clan-transfer"){if(m.role!=="leader")fail("Leader required.",403);m.role="co-leader";target.role="leader";}
        else if(op==="clan-member-role"){if(m.role!=="leader"||!roles.slice(1).includes(input.role))fail("Leader required.",403);target.role=input.role;}
        else {if(m.role!=="leader"&&target.role!=="member")fail("Leader required.",403);c.members=c.members.filter(p=>p!==target);}break;
      }
      case "clan-role-create":requireManager();cap(c.roles,20);{const name=text(input.name,25);if(c.roles.some(r=>r.name.toLowerCase()===name.toLowerCase())||roles.includes(name.toLowerCase()))fail("Role name already used.",409);c.roles.push({id:id(),name});}break;
      case "clan-role-delete":requireManager();c.roles=c.roles.filter(r=>r.id!==input.id);for(const p of c.members)p.roles=p.roles.filter(r=>r!==input.id);for(const ch of c.channels){ch.view=ch.view.filter(r=>r!==input.id);ch.send=ch.send.filter(r=>r!==input.id);}break;
      case "clan-role-assign":{requireManager();const target=c.members.find(p=>p.user===input.target);if(!target||!c.roles.some(r=>r.id===input.id))fail("Role unavailable.",404);target.roles=target.roles.includes(input.id)?target.roles.filter(r=>r!==input.id):[...target.roles,input.id];break;}
      case "clan-channel-create":case "clan-channel-update":{
        requireManager();const name=text(input.name,32);if(!/^[a-z0-9-]{1,32}$/.test(name))fail("Use lowercase letters, numbers or hyphens.");
        const ch=c.channels.find(ch=>ch.id===input.id);
        if(op==="clan-channel-update"&&!ch)fail("Channel unavailable.",404);
        if(c.channels.some(x=>x!==ch&&x.name===name))fail("Channel name already used.",409);
        const valid=[...roles,...c.roles.map(r=>r.id)];
        const permissions=v=>{if(!Array.isArray(v)||v.length>23||v.some(x=>!valid.includes(x)))fail("Invalid permissions.");return [...new Set(v)];};
        const view=permissions(input.view),send=permissions(input.send);
        if(send.some(r=>!view.includes(r)))fail("Send permission requires view permission.");
        if(ch)Object.assign(ch,{name,view,send});else{cap(c.channels,30);c.channels.push({id:id(),name,view,send,messages:[]});}break;
      }
      case "clan-channel-delete":requireManager();c.channels=c.channels.filter(ch=>ch.id!==input.id);break;
      case "clan-message":{requireClan();const ch=c.channels.find(ch=>ch.id===input.id);if(!ch||!channelVisible(ch,m)||!channelWritable(ch,m))fail("Channel unavailable.",403);ch.messages.push({id:id(),from:me.id,body:text(input.body,600),at:now()});if(ch.messages.length>100)ch.messages.shift();break;}
      case "clan-message-delete":{requireClan();const ch=c.channels.find(ch=>ch.id===input.id);if(!ch||!channelVisible(ch,m))fail("Channel unavailable.",403);ch.messages=ch.messages.filter(msg=>msg.id!==input.message||!(manager(m)||msg.from===me.id));break;}
      default:fail("Unknown clan action.",404);
    }
    return {ok:true};
  });
}
