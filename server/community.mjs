import {normalizeBio} from "../src/profile-markdown.mjs";
import {profileArt} from "./profile-art.mjs";
import {Buffer} from "node:buffer";
import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const text=(v,n)=>{if(typeof v!=="string"||!v.trim()||v.length>n)fail("Invalid text.");return v.trim();};
const cap=(items,n)=>{if(items.length>=n)fail("Storage limit reached.",409);};
const visibility=v=>{if(v!=="public"&&v!=="private")fail("Invalid visibility.");return v;};
const accents=["mint","sky","violet"];
export function communityAction({db,mutate,me,op,input,now,blocked,publicUser}){
  const posts=db.posts??[],folders=db.folders??[],extensions=db.extensions??[];
  const user=id=>db.users.find(u=>u.id===id);
  const accessible=p=>p&&(p.owner===me?.id||p.visibility==="public")&&(!me||!blocked(db,me.id,p.owner));
  const serialize=p=>({id:p.id,owner:publicUser(user(p.owner)),body:p.body,visibility:p.visibility,at:p.at,likes:p.likes.length,liked:p.likes.includes(me?.id),comments:p.comments.filter(c=>!me||!blocked(db,me.id,c.owner)).map(c=>({id:c.id,owner:publicUser(user(c.owner)),body:c.body,at:c.at})),owned:p.owner===me?.id});
  const profilePost=p=>({id:p.id,body:p.body,visibility:p.visibility,at:p.at,likes:p.likes.length,commentCount:p.comments.filter(c=>!me||!blocked(db,me.id,c.owner)).length});
  const playerPosts=(id,includePrivate=false)=>posts.filter(p=>p.owner===id&&(includePrivate||p.visibility==="public")&&accessible(p)).slice(-100).reverse().map(profilePost);
  const media=db.profileMedia??[];
  const visibleMedia=owner=>media.filter(m=>m.owner===owner&&(m.purpose!=="status"||now()-m.at<86400000));
  const mediaInfo=m=>({id:m.id,kind:m.kind,purpose:m.purpose,at:m.at});
  if(op==="profile-media-get"){
    const m=media.find(m=>m.id===input.id&&m.owner===input.target);
    if(!m||!visibleMedia(m.owner).includes(m)||me&&blocked(db,me.id,m.owner))fail("Media unavailable.",404);
    return {mime:m.mime,data:m.data};
  }
  if(op==="profile-media-list"){
    if(!me)fail("Connect your local profile first.",401);
    return visibleMedia(me.id).map(mediaInfo);
  }
  if(op==="public-profile"){
    const target=user(input.target);if(!target||me&&blocked(db,me.id,target.id))fail("Player unavailable.",404);
    return {...publicUser(target),bio:normalizeBio(target.bio??""),aboutBackground:target.selectedAboutArt==="plain"?"plain":"art",art:profileArt.find(a=>a.id===target.selectedArt&&(target.artRewards??[]).includes(a.id))?.image??"",aboutArt:profileArt.find(a=>a.id===target.selectedAboutArt&&(target.artRewards??[]).includes(a.id))?.image??"",languages:target.languages??[],links:target.links??{},media:visibleMedia(target.id).map(mediaInfo),posts:playerPosts(target.id),folders:folders.filter(f=>f.owner===target.id&&f.visibility==="public").map(f=>({id:f.id,name:f.name,posts:f.posts.map(id=>posts.find(p=>p.id===id)).filter(p=>p?.visibility==="public"&&accessible(p)).map(serialize)}))};
  }
  if(!me)fail("Connect your local profile first.",401);
  if(op==="profile-backgrounds")return {items:profileArt.filter(a=>(me.artRewards??[]).includes(a.id)),selected:me.selectedArt??"",aboutSelected:me.selectedAboutArt??""};
  if(op==="community-profile-posts")return {posts:playerPosts(me.id,true)};
  if(op==="community-state")return {posts:posts.filter(accessible).slice(-50).reverse().map(serialize),folders:folders.filter(f=>f.owner===me.id),me:me.id};
  if(op==="extensions-state")return {verified:!!me.developerVerified,rewards:me.extensionRewards??0,items:extensions.filter(e=>e.status==="approved"||e.owner===me.id).map(e=>({...e,enabled:(me.enabledExtensions??[]).includes(e.id)}))};
  return mutate(d=>{
    d.posts??=[];d.folders??=[];d.extensions??=[];
    const owner=d.users.find(u=>u.id===me.id);
    const post=d.posts.find(p=>p.id===input.id);
    const folder=d.folders.find(f=>f.id===input.id&&f.owner===me.id);
    d.profileMedia??=[];
    if(op==="profile-media-publish"){
      const {id,kind,purpose,mime,data}=input;
      if(typeof id!=="string"||!/^[a-f0-9]{32}$/.test(id)||!["screenshot","video"].includes(kind)||!["status","gallery"].includes(purpose)
        ||typeof data!=="string"||data.length>2796204||data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))fail("Invalid or oversized capture.");
      const bytes=Buffer.from(data,"base64");
      if(bytes.toString("base64")!==data)fail("Invalid capture encoding.");
      const png=mime==="image/png"&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
      const webm=mime==="video/webm"&&bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
      const mp4=mime==="video/mp4"&&bytes.subarray(4,8).toString()==="ftyp";
      if(!bytes.length||bytes.length>2097152||(kind==="screenshot"?!png:!(webm||mp4)))fail("Unsupported capture format or size.");
      d.profileMedia=d.profileMedia.filter(m=>now()-m.at<86400000||m.purpose!=="status");
      const prior=d.profileMedia.find(m=>m.owner===me.id&&m.id===id);
      if(!prior&&d.profileMedia.filter(m=>m.owner===me.id).length>=4)fail("Public capture limit reached.",409);
      if(!prior&&d.profileMedia.length>=8)fail("Public media storage full.",409);
      d.profileMedia=d.profileMedia.filter(m=>!(m.owner===me.id&&(m.id===id||purpose==="status"&&m.purpose==="status")));
      d.profileMedia.push({id,owner:me.id,kind,purpose,mime,data,at:now()});return {ok:true};
    }
    if(op==="profile-media-remove"){
      d.profileMedia=d.profileMedia.filter(m=>!(m.owner===me.id&&m.id===input.id));return {ok:true};
    }
    switch(op){
      case "profile-about-background-select":if(input.id!==""&&input.id!=="plain"&&(!profileArt.some(a=>a.id===input.id)||!(owner.artRewards??[]).includes(input.id)))fail("Artwork has not been earned.",403);owner.selectedAboutArt=input.id;break;
      case "profile-background-select":if(input.id!==""&&(!profileArt.some(a=>a.id===input.id)||!(owner.artRewards??[]).includes(input.id)))fail("Artwork has not been earned.",403);owner.selectedArt=input.id;break;
      case "community-post":cap(d.posts.filter(p=>p.owner===me.id),100);cap(d.posts,5000);d.posts.push({id:randomUUID(),owner:me.id,body:text(input.body,1000),visibility:visibility(input.visibility),at:now(),likes:[],comments:[]});break;
      case "community-like":if(!accessible(post)||post.visibility!=="public")fail("Post unavailable.",404);if(post.likes.includes(me.id))post.likes=post.likes.filter(id=>id!==me.id);else post.likes.push(me.id);break;
      case "community-comment":if(!accessible(post)||post.visibility!=="public")fail("Post unavailable.",404);cap(post.comments,100);post.comments.push({id:randomUUID(),owner:me.id,body:text(input.body,400),at:now()});break;
      case "community-delete":if(!post||post.owner!==me.id)fail("Post unavailable.",404);d.posts=d.posts.filter(p=>p.id!==post.id);for(const f of d.folders)f.posts=f.posts.filter(id=>id!==post.id);break;
      case "community-folder":cap(d.folders.filter(f=>f.owner===me.id),30);d.folders.push({id:randomUUID(),owner:me.id,name:text(input.name,50),visibility:visibility(input.visibility),posts:[]});break;
      case "community-folder-visibility":if(!folder)fail("Folder unavailable.",404);folder.visibility=visibility(input.visibility);break;
      case "community-folder-delete":if(!folder)fail("Folder unavailable.",404);d.folders=d.folders.filter(f=>f!==folder);break;
      case "community-folder-save":{const p=d.posts.find(p=>p.id===input.post);if(!folder||!accessible(p))fail("Folder or post unavailable.",404);if(folder.posts.includes(p.id))folder.posts=folder.posts.filter(id=>id!==p.id);else{cap(folder.posts,100);folder.posts.push(p.id);}break;}
      case "extension-submit":if(!owner.developerVerified)fail("Developer verification required.",403);if(!accents.includes(input.accent))fail("Unsupported extension configuration.");cap(d.extensions.filter(e=>e.owner===me.id),20);d.extensions.push({id:randomUUID(),owner:me.id,name:text(input.name,50),description:text(input.description,250),accent:input.accent,status:"pending",at:now()});break;
      case "extension-toggle":{const ext=d.extensions.find(e=>e.id===input.id&&e.status==="approved");if(!ext)fail("Extension unavailable.",404);owner.enabledExtensions??=[];if(owner.enabledExtensions.includes(ext.id))owner.enabledExtensions=owner.enabledExtensions.filter(id=>id!==ext.id);else owner.enabledExtensions=[ext.id];break;}
      default:fail("Unknown action.",404);
    }
    return {ok:true};
  });
}
export function communityAdmin({db,mutate,op,input}){
  if(op==="community-admin")return {pending:(db.extensions??[]).filter(e=>e.status==="pending")};
  return mutate(d=>{
    if(op==="profile-background-grant"){const u=d.users.find(u=>u.id===input.target);const art=profileArt.find(a=>a.id===input.id&&a.mission===input.mission);if(!u||!art)fail("Unknown player or official mission reward.");u.artRewards??=[];if(!u.artRewards.includes(art.id))u.artRewards.push(art.id);return {ok:true};}
    if(op==="developer-verify"){const u=d.users.find(u=>u.id===input.target);if(!u||typeof input.verified!=="boolean")fail("Invalid developer.");u.developerVerified=input.verified;return {ok:true};}
    if(op==="extension-review"){const e=(d.extensions??[]).find(x=>x.id===input.id&&x.status==="pending");if(!e||typeof input.approved!=="boolean")fail("Invalid review.");const reward=input.approved?(input.reward??0):0;if(!Number.isSafeInteger(reward)||reward<0||reward>10000)fail("Invalid reward.");e.status=input.approved?"approved":"rejected";const u=d.users.find(u=>u.id===e.owner);u.extensionRewards=(u.extensionRewards??0)+reward;return {ok:true};}
    fail("Unknown action.",404);
  });
}
