import {clanGameAction,clanGameAdmin} from "./clan-game.mjs";
import {ticketAction,ticketAdmin} from "./tickets.mjs";
import {clanAction} from "./clans.mjs";
import {bioValid} from "../src/profile-markdown.mjs";
import {URL} from "node:url";
import {communityAction,communityAdmin} from "./community.mjs";
import { Buffer } from "node:buffer";
import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!_-~";
const hash = value => createHash("sha256").update(value).digest("hex");
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const clean = (value, max, required = true) => {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) fail("Invalid text.");
  return value.trim();
};
const limit = (list, count) => { if (list.length >= count) fail("Storage limit reached.", 409); };
const profileHosts={YouTube:["youtube.com","www.youtube.com","m.youtube.com"],Reddit:["reddit.com","www.reddit.com","old.reddit.com"],Instagram:["instagram.com","www.instagram.com"],Snapchat:["snapchat.com","www.snapchat.com"],Discord:["discord.com","www.discord.com"],Pinterest:["pinterest.com","www.pinterest.com"],X:["x.com","www.x.com","twitter.com","www.twitter.com"],Twitch:["twitch.tv","www.twitch.tv"],Facebook:["facebook.com","www.facebook.com","m.facebook.com"],LinkedIn:["linkedin.com","www.linkedin.com"]};
const profileLinks=value=>Object.fromEntries(Object.entries(profileHosts).flatMap(([platform,hosts])=>{try{const raw=value?.[platform];if(typeof raw!=="string"||raw.length>512)return [];const url=new URL(raw);if(url.protocol!=="https:"||url.username||url.password||url.port||!hosts.includes(url.hostname)||url.pathname==="/")return [];url.search="";url.hash="";return [[platform,url.href]];}catch{return [];}}));
const tokenValid = token => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
const pair = (a, b) => [a, b].sort().join(":");
export function createSocialStore(file, now = Date.now) {
  let db = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { version: 1, users: [], relations: [], threads: [], drafts: [], notices: [], reads: [], blocks: [] };
  if (db.version !== 1) throw Error("Unsupported social database version.");
  const presence = new Map();
  const save = next => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const encoded = JSON.stringify(next);
    if (Buffer.byteLength(encoded) > 16 * 1024 * 1024) fail("Social database capacity reached.", 507);
    writeFileSync(file + ".tmp", encoded, { mode: 0o600 });
    renameSync(file + ".tmp", file);
    db = next;
  };
  const mutate = fn => { const next = JSON.parse(JSON.stringify(db)); const result = fn(next); save(next); return result; };
  const identify = token => tokenValid(token) && db.users.find(u => u.secret === hash(token));
  const publicUser = u => ({ id: u.id, name: u.name, address: u.id + "@blockxymail.io",
    presence: now() - (presence.get(u.id) ?? -Infinity) < 45000 ? u.presence : "offline" });
  const blocked = (d, a, b) => d.blocks.some(x => x.key === pair(a,b));
  const userFor = (d, id) => d.users.find(u => u.id === id);
  const lookup = (d, query) => d.users.find(u => u.id === query || u.id + "@blockxymail.io" === query) ?? d.users.find(u => u.name.toLowerCase() === query.toLowerCase());
  function connect(token, input) {
    if (!tokenValid(token)) fail("Invalid device key.", 401);
    const name = clean(input.name, 15);
    if (!/^[A-Za-z0-9_]{3,15}$/.test(name)) fail("Use a 3–15 character username.");
    const preferred = ["online","idle","dnd"].includes(input.presence) ? input.presence : "online";
    const existing = identify(token);
    const result = mutate(d => {
      if (d.users.some(u => u.name.toLowerCase() === name.toLowerCase() && u.id !== existing?.id)) fail("Username already taken.", 409);
      let u = existing && userFor(d, existing.id);
      if (!u) {
        limit(d.users, 1000);
        let id;
        do { id = Array.from({length:15}, () => alphabet[randomInt(alphabet.length)]).join(""); }
        while (d.users.some(x => x.id === id) || !/[A-Z]/.test(id) || !/[a-z]/.test(id) || !/\d/.test(id) || !/[!_~-]/.test(id));
        u = { id, secret: hash(token), name, presence: preferred };
        d.users.push(u);
      }
      u.name = name; u.presence = preferred;
      if(input.links&&typeof input.links==="object")u.links=profileLinks(input.links);
      if(typeof input.bio==="string"){if(!bioValid(input.bio))fail("About me must be at most 150 characters.");u.bio=input.bio.trim();}
      if(Array.isArray(input.languages))u.languages=input.languages.filter(x=>typeof x==="string"&&x.length<=24).slice(0,15);
      if(typeof input.allowFriendRequests==="boolean")u.allowFriendRequests=input.allowFriendRequests;
      return u;
    });
    presence.set(result.id, now());
    return publicUser(result);
  }
  function snapshot(me) {
    presence.set(me.id, now());
    const relations = db.relations.filter(r => r.from === me.id || r.to === me.id).map(r => ({
      id:r.id, status:r.status, incoming:r.to === me.id, at:r.at, user:publicUser(userFor(db, r.from === me.id ? r.to : r.from))
    }));
    const threads = db.threads.filter(t => t.members.includes(me.id)).map(t => ({
      id:t.id, subject:t.subject, peer:publicUser(userFor(db,t.members.find(id=>id!==me.id))),
      incoming:t.messages.some(m=>m.from!==me.id), outgoing:t.messages.some(m=>m.from===me.id),
      trash:t.trash.includes(me.id), unread:t.unread.includes(me.id), at:t.messages.at(-1).at,
      preview:t.messages.at(-1).body.slice(0,140)
    })).sort((a,b)=>b.at-a.at);
    const notices = db.notices.filter(n=>!n.to || n.to===me.id).map(n=>({...n,unread:!db.reads.some(r=>r.user===me.id&&r.id===n.id)})).sort((a,b)=>b.at-a.at);
    return { me:publicUser(me), relations, threads, notices, drafts:db.drafts.filter(d=>d.owner===me.id).map(d=>({id:d.id,to:d.to,subject:d.subject,body:d.body,at:d.at})),
      blocked:db.blocks.filter(b=>b.by===me.id).map(b=>publicUser(userFor(db,b.other))) };
  }
  function action(token, op, input = {}) {
    if (op === "connect") return connect(token,input);
    const me = identify(token);
    if(["public-profile","profile-backgrounds","profile-background-select","profile-about-background-select","profile-media-list","profile-media-get","profile-media-publish","profile-media-remove"].includes(op)||typeof op==="string"&&(op.startsWith("community-")||op.startsWith("extension-")||op==="extensions-state"))return communityAction({db,mutate,me,op,input,now,blocked,publicUser});
    if (!me) fail("Connect your local profile first.", 401);
    if (op === "state") return snapshot(me);
    if(typeof op==="string"&&op.startsWith("ticket-")){if(op.startsWith("ticket-admin-"))fail("Administrator required.",403);return ticketAction({db,mutate,me,op,input,now});}
    if(typeof op==="string"&&op.startsWith("clan-war-admin-"))fail("Administrator required.",403);
    if(typeof op==="string"&&(/^clan-(base|game|mission|pass|war)-/.test(op)))return clanGameAction({db,mutate,me,op,input,now});
    if(typeof op==="string"&&op.startsWith("clan-"))return clanAction({db,mutate,me,op,input,now,publicUser,blocked});
    if(op==="profile-visitors"){
      return (db.visits??[]).filter(v=>v.owner===me.id&&!blocked(db,me.id,v.viewer)&&userFor(db,v.viewer))
        .sort((a,b)=>b.at-a.at).slice(0,100).map(v=>({user:publicUser(userFor(db,v.viewer)),at:v.at,count:v.count}));
    }
    if(op==="profile-view"){
      const target=userFor(db,clean(input.target,15));
      if(!target||blocked(db,me.id,target.id))fail("Player unavailable.",404);
      if(target.id!==me.id)mutate(d=>{
        d.visits??=[];
        const current=d.visits.find(v=>v.owner===target.id&&v.viewer===me.id);
        if(current){if(now()-current.at>=60000){current.at=now();current.count=Math.min(100000,current.count+1);}}
        else{const owned=d.visits.filter(v=>v.owner===target.id).sort((a,b)=>a.at-b.at);if(owned.length>=100)d.visits=d.visits.filter(v=>v!==owned[0]);d.visits.push({owner:target.id,viewer:me.id,at:now(),count:1});}
      });
      return publicUser(target);
    }
    if(op==="friend-preference"){
      if(typeof input.allowFriendRequests!=="boolean")fail("Invalid friend request preference.");
      return mutate(d=>{userFor(d,me.id).allowFriendRequests=input.allowFriendRequests;return {ok:true};});
    }
    if (op === "search") {
      const target = lookup(db, clean(input.query, 80));
      return target && target.id !== me.id && !blocked(db, me.id,target.id) ? publicUser(target) : null;
    }
    if (op === "thread") {
      const t = db.threads.find(t=>t.id===input.id && t.members.includes(me.id));
      if (!t) fail("Conversation not found.",404);
      return {id:t.id,subject:t.subject,messages:t.messages.map(m=>({...m,sender:publicUser(userFor(db,m.from))}))};
    }
    return mutate(d => {
      const target = userFor(d,input.target);
      const relation = d.relations.find(r=>r.id===input.id && (r.from===me.id || r.to===me.id));
      const thread = d.threads.find(t=>t.id===input.id && t.members.includes(me.id));
      const removeRelation = r => { d.relations = d.relations.filter(x=>x!==r); };
      const assertTarget = () => { if (!target || target.id===me.id || blocked(d,me.id,target.id)) fail("Player unavailable.",404); };
      switch (op) {
        case "request":
          assertTarget();
          if(target.allowFriendRequests===false)fail("Player is not accepting friend requests.",403);
          if(d.relations.some(r=>r.key===pair(me.id,target.id))) fail("Friend or pending request already exists.",409);
          for(const id of [me.id,target.id]) limit(d.relations.filter(r=>r.from===id||r.to===id),200);
          d.relations.push({id:randomUUID(),key:pair(me.id,target.id),from:me.id,to:target.id,status:"pending",at:now()}); break;
        case "accept": case "decline": case "cancel": case "remove":
          if(!relation || (op==="remove"?relation.status!=="accepted":relation.status!=="pending") ||
            (["accept","decline"].includes(op)&&relation.to!==me.id) || (op==="cancel"&&relation.from!==me.id)) fail("Request unavailable.",404);
          if(op==="accept") relation.status="accepted"; else removeRelation(relation); break;
        case "block":
          if(!target||target.id===me.id) fail("Player unavailable.",404);
          if(!d.blocks.some(b=>b.by===me.id&&b.other===target.id)){
            limit(d.blocks.filter(b=>b.by===me.id),200);
            d.blocks.push({by:me.id,other:target.id,key:pair(me.id,target.id)});
          }
          d.relations=d.relations.filter(r=>r.key!==pair(me.id,target.id)); break;
        case "unblock": d.blocks=d.blocks.filter(b=>!(b.by===me.id&&b.other===input.target)); break;
        case "send": {
          const to=lookup(d,clean(input.to,80)); if(!to||to.id===me.id||blocked(d,me.id,to.id)) fail("Recipient unavailable.",404);
          for(const id of [me.id,to.id])limit(d.threads.filter(t=>t.members.includes(id)),200);
          const subject=clean(input.subject,120),body=clean(input.body,4000);
          d.threads.push({id:randomUUID(),members:[me.id,to.id],subject,messages:[{id:randomUUID(),from:me.id,body,at:now()}],trash:[],unread:[to.id]});
          if(input.draftId)d.drafts=d.drafts.filter(x=>!(x.owner===me.id&&x.id===input.draftId));
          break;
        }
        case "reply": {
          if(!thread||thread.trash.includes(me.id)||blocked(d,...thread.members)) fail("Conversation unavailable.",404);
          limit(thread.messages,100);
          thread.messages.push({id:randomUUID(),from:me.id,body:clean(input.body,4000),at:now()});
          thread.unread=thread.members.filter(id=>id!==me.id); break;
        }
        case "read": case "unread": case "trash": case "restore": {
          if(!thread) fail("Conversation unavailable.",404);
          const field=op==="read"||op==="unread"?"unread":"trash";
          thread[field]=thread[field].filter(id=>id!==me.id);
          if(op==="unread"||op==="trash")thread[field].push(me.id);
          break;
        }
        case "draft": {
          const existing=d.drafts.find(x=>x.owner===me.id&&x.id===input.id);
          if(!existing)limit(d.drafts.filter(x=>x.owner===me.id),30);
          const item={id:existing?.id??randomUUID(),owner:me.id,to:clean(input.to,80,false),subject:clean(input.subject,120,false),body:clean(input.body,4000,false),at:now()};
          if(existing)Object.assign(existing,item);else d.drafts.push(item);break;
        }
        case "delete-draft": d.drafts=d.drafts.filter(x=>!(x.owner===me.id&&x.id===input.id));break;
        case "notice-read": case "notices-read": {
          for(const n of d.notices.filter(n=>(!n.to||n.to===me.id)&&(op==="notices-read"||n.id===input.id)))
            if(!d.reads.some(r=>r.user===me.id&&r.id===n.id))d.reads.push({user:me.id,id:n.id});
          break;
        }
        default: fail("Unknown action.",404);
      }
      return {ok:true};
    });
  }
  function publish(input) {
    return mutate(d=>{
      if(input.to&&!userFor(d,input.to))fail("Player unavailable.",404);
      if(!["announcement","update","maintenance","account","game-day","achievement","badge","like"].includes(input.type))fail("Invalid notification type.");
      const n={id:randomUUID(),type:input.type,title:clean(input.title,120),body:clean(input.body,2000),at:now(),...(input.to?{to:input.to}:{})};
      d.notices.push(n);
      if(d.notices.length>500){const old=d.notices.shift();d.reads=d.reads.filter(r=>r.id!==old.id);}
      return n.id;
    });
  }
  return {action,publish,admin:(op,input)=>op.startsWith("clan-war-admin-")?clanGameAdmin({mutate,op,input,now}):op.startsWith("ticket-admin-")?ticketAdmin({db,mutate,op,input,now}):communityAdmin({db,mutate,op,input})};
}
export function adminAllowed(supplied, expected) {
  return typeof expected==="string" && expected.length>=32 && typeof supplied==="string" &&
    timingSafeEqual(Buffer.from(hash(supplied)),Buffer.from(hash(expected)));
}
