import {readProfile} from "./menu-data";
import {loadPreferences} from "./settings/preferences";
import "./social.css";
type Section = "friends"|"mail"|"notifications";
type User = {id:string; name:string;address:string;presence:string};
export type ProfilePost={id:string;body:string;visibility:"public"|"private";at:number;likes:number;commentCount:number};
export type ProfileVisitor={user:User;at:number;count:number};
type Relation = {id:string;status:string;incoming:boolean;at:number;user:User};
type Thread = {id:string;subject:string;peer:User;incoming:boolean;outgoing:boolean;trash:boolean;unread:boolean;at:number;preview:string};
type Draft = {id:string;to:string;subject:string;body:string;at:number};
type Notice = {id:string;type:string;title:string;body:string;at:number;unread:boolean};
type Snapshot = {me:User;relations:Relation[];threads:Thread[];drafts:Draft[];notices:Notice[];blocked:User[]};
type Conversation = {id:string;subject:string;messages:{id:string;sender:User;body:string;at:number}[]};
type StorageLike = Pick<Storage,"getItem"|"setItem">;
const key = "blockxy.social.device.v1";
const timestamp = (at:number) => new Date(at).toLocaleString();
export function mountSocialPanel(storage?:StorageLike,openPublic?:(uid:string)=>void) {
  const el = (id:string) => document.querySelector<HTMLElement>("#"+id)!;
  let token = "", data:Snapshot|undefined, section:Section|undefined, tab="Friends", page=0, generation=0;
  let polling=false;
  let busy=false, error="", filter="", target:User|null=null, conversation:Conversation|undefined, compose:Draft|undefined, viewingUser:User|undefined;
  let replyBody="",sharedTarget:string|undefined;
  try { token=storage?.getItem(key)??""; } catch { /* storage unavailable */ }
  const node = (tag:string,text="",className="") => {const n=document.createElement(tag);n.textContent=text;n.className=className;return n;};
  const button = (label:string,fn:()=>void,disabled=false) => {
    const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;b.addEventListener("click",fn);return b;
  };
  const input = (label:string,value:string,max:number,change:(v:string)=>void,multiline=false) => {
    const wrapper=node("label",label),field=document.createElement(multiline?"textarea":"input") as HTMLInputElement|HTMLTextAreaElement;
    field.value=value;field.maxLength=max;field.addEventListener("input",()=>change(field.value));wrapper.append(field);return wrapper;
  };
  async function api<T>(op:string,payload:object={}):Promise<T>{
    const res=await fetch("/api/social",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op,input:payload}),signal:AbortSignal.timeout(7000)});
    const value=await res.json().catch(()=>({error:"Social service is unavailable."}));
    if(!res.ok)throw Error(value.error??"Social service is unavailable.");
    return value as T;
  }
  function count(id:string,n:number){const b=el(id);b.hidden=n===0;b.textContent=n>99?"99+":String(n);}
  function badges(){
    count("friends-count",data?.relations.filter(r=>r.incoming&&r.status==="pending").length??0);
    count("mail-count",data?.threads.filter(t=>t.unread&&!t.trash).length??0);
    count("notifications-count",data?.notices.filter(n=>n.unread).length??0);
    const rail=el("friend-list");rail.replaceChildren();
    const friends=data?.relations.filter(r=>r.status==="accepted")??[];
    if(!friends.length)rail.append(node("p","No friends yet","friends-empty"));
    else for(const r of friends.slice(0,20))rail.append(button(r.user.name+" · "+r.user.presence,()=>userCard(r.user)));
    const preview=button("CHATGPT",()=>openPublic?.("chatgpt-preview"));
    preview.title="Local public profile preview";preview.className="friend-preview";rail.append(preview);
    if(data){
      el("profile-mail-address").textContent=data.me.address;(el("profile-copy-mail") as HTMLButtonElement).disabled=false;
      el("profile-uid").textContent=data.me.id;
      const copy=el("profile-copy-uid") as HTMLButtonElement;copy.disabled=false;
    }
  }
  if(openPublic){
    const rail=el("friend-list");
    const preview=button("CHATGPT",()=>openPublic("chatgpt-preview"));
    preview.title="Local public profile preview";preview.className="friend-preview";rail.append(preview);
  }
  el("profile-copy-uid").addEventListener("click",()=>{if(data&&typeof navigator!=="undefined")void navigator.clipboard?.writeText(data.me.id).catch(()=>undefined);});
  el("profile-copy-mail").addEventListener("click",()=>{if(data&&typeof navigator!=="undefined")void navigator.clipboard?.writeText(data.me.address).catch(()=>undefined);});
  let lastFriendPreference:boolean|undefined;
  async function syncFriendPreference(){
    if(!token||!storage)return;
    const allowFriendRequests=loadPreferences(storage).allowFriendRequests;
    if(lastFriendPreference===allowFriendRequests)return;
    await api("friend-preference",{allowFriendRequests});lastFriendPreference=allowFriendRequests;
  }
  async function refresh(renderPanel=true){
    if(!token)return;
    await syncFriendPreference();
    const fresh=await api<Snapshot>("state");
    data=fresh;badges();
    if(renderPanel&&section&&!compose&&!conversation&&!viewingUser)render();
  }
  async function run(fn:()=>Promise<void>){
    if(busy)return;
    busy=true;error="";const ticket=generation;
    try{await fn();}catch(e){if(ticket===generation)error=e instanceof Error?e.message:"Request failed.";}
    finally{busy=false;if(section)render();}
  }
  const act=(op:string,payload:object={},after?:()=>void)=>void run(async()=>{const ticket=generation;await api(op,payload);await refresh(false);if(ticket===generation)after?.();});
  function connect(){
    void run(async()=>{
      if(!storage)throw Error("Browser storage is required for your device key.");
      const p=readProfile(storage);
      if(!/^[A-Za-z0-9_]{3,15}$/.test(p.name))throw Error("Save a valid username in Profile first.");
      if(!/^[a-f0-9]{64}$/.test(token)){
        token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
        storage.setItem(key,token);
      }
      await api("connect",{name:p.name,bio:p.bio??"",languages:p.languages??[],links:p.socialLinks??{},presence:p.presence??"online",allowFriendRequests:loadPreferences(storage).allowFriendRequests});lastFriendPreference=undefined;await refresh(false);
    });
  }
  function tabs(root:HTMLElement,names:string[]){
    const nav=node("nav","","social-tabs");nav.setAttribute("aria-label","Sections");
    for(const name of names){const b=button(name,()=>{tab=name;page=0;filter="";target=null;compose=undefined;conversation=undefined;viewingUser=undefined;replyBody="";render();},busy);
      b.setAttribute("aria-pressed",String(tab===name));nav.append(b);}
    root.append(nav);
  }
  function list<T>(root:HTMLElement,items:T[],empty:string,draw:(x:T)=>HTMLElement){
    const pages=Math.max(1,Math.ceil(items.length/20));page=Math.min(page,pages-1);
    if(!items.length)root.append(node("p",empty,"social-empty"));
    for(const item of items.slice(page*20,page*20+20))root.append(draw(item));
    if(pages>1){const row=node("div","","social-actions");row.append(button("Previous",()=>{page--;render();},page===0),node("span",String(page+1)+" / "+pages),button("Next",()=>{page++;render();},page+1>=pages));root.append(row);}
  }
  function userCard(user:User){
    if(!data||!confirm("Open "+user.name+"'s profile? Your username and visit time will be visible to that player."))return;
    void run(async()=>{const ticket=generation;const viewed=await api<User>("profile-view",{target:user.id});if(ticket===generation){if(openPublic)openPublic(viewed.id);else viewingUser=viewed;}});
  }
  function render(){
    if(!section)return;
    const root=el(section+"-options");root.replaceChildren();
    if(error) {const msg=node("p",error,"social-error");msg.setAttribute("role","alert");root.append(msg);}
    if(section==="friends"&&openPublic)root.append(button("View CHATGPT (preview)",()=>openPublic("chatgpt-preview")));
    if(!data){
      root.append(node("p","Connect your saved profile to the local social service. No public account is created."),button("Connect local profile",connect,busy));
      return;
    }
    const header=node("div","","social-account");
    header.append(node("span",data.me.name+" · "+data.me.address),button("Sync profile",connect,busy),button("Refresh",()=>void run(()=>refresh(false)),busy));root.append(header);
    if(sharedTarget){
      const uid=sharedTarget;
      root.append(node("p","Opening this profile records your username and visit time for the profile owner."),button("Open shared profile",()=>void run(async()=>{const ticket=generation;const viewed=await api<User>("profile-view",{target:uid});if(ticket===generation){viewingUser=viewed;sharedTarget=undefined;}}),busy));return;
    }
    if(viewingUser){const u=viewingUser;root.append(button("Back",()=>{viewingUser=undefined;render();}),node("h3",u.name),node("p","UID "+u.id),node("p",u.address),node("p",u.presence),button("Block player",()=>act("block",{target:u.id},()=>{viewingUser=undefined;target=null;}),busy));return;}
    if(section==="friends"){
      tabs(root,["Friends","Requests","Sent"]);
      if(tab==="Friends"){
        let query="";
        const search=node("div","","social-actions");search.append(input("Find player by username or UID","",80,v=>query=v),button("Find",()=>void run(async()=>{target=await api<User|null>("search",{query});if(!target)error="No matching player.";}),busy));root.append(search);
        if(target){const t=target;const row=node("div","","social-item");row.append(node("strong",t.name),button("View profile",()=>userCard(t)),button("Send request",()=>act("request",{target:t.id},()=>{target=null;}),busy));root.append(row);}
      }
      const rows=data.relations.filter(r=>tab==="Friends"?r.status==="accepted":r.status==="pending"&&r.incoming===(tab==="Requests"));
      root.append(input("Filter "+tab.toLowerCase(),filter,80,v=>{filter=v;page=0;const listRoot=el("social-friend-results");listRoot.replaceChildren();drawFriends(listRoot);}));
      const result=node("div");result.id="social-friend-results";root.append(result);
      function drawFriends(container:HTMLElement){list(container,rows.filter(r=>r.user.name.toLowerCase().includes(filter.toLowerCase())),tab==="Friends"?"No friends yet.":tab==="Requests"?"No incoming requests.":"No sent requests.",r=>{
        const row=node("article","","social-item");row.append(node("strong",r.user.name),node("p",r.status==="accepted"?r.user.presence:timestamp(r.at)),button("View profile",()=>userCard(r.user)));
        if(r.status==="accepted")row.append(button("Remove",()=>act("remove",{id:r.id}),busy));
        else if(r.incoming)row.append(button("Accept",()=>act("accept",{id:r.id}),busy),button("Decline",()=>act("decline",{id:r.id}),busy));
        else row.append(button("Cancel request",()=>act("cancel",{id:r.id}),busy));return row;
      });}drawFriends(result);
      if(tab==="Friends"&&data.blocked.length){root.append(node("h3","Blocked players"));for(const u of data.blocked)root.append(button("Unblock "+u.name,()=>act("unblock",{target:u.id}),busy));}
    }else if(section==="mail"){
      const mailGrid=node("div","","mail-grid"),rail=node("aside","","mail-folders"),body=node("section","","mail-content");
      rail.append(button("Compose",()=>{compose={id:"",to:"",subject:"",body:"",at:0};conversation=undefined;render();}));
      tabs(rail,["Inbox","Sent","Drafts","Trash"]);mailGrid.append(rail,body);root.append(mailGrid);
      if(compose){
        const d=compose;body.append(input("To (username or Blockxymail address)",d.to,80,v=>d.to=v),input("Subject",d.subject,120,v=>d.subject=v),input("Message",d.body,4000,v=>d.body=v,true),
          button("Send",()=>act("send",{...d,draftId:d.id},()=>{compose=undefined;tab="Sent";}),busy),
          button("Save draft",()=>act("draft",d,()=>{compose=undefined;tab="Drafts";}),busy),button("Close composer",()=>{compose=undefined;render();}));return;
      }
      if(conversation){
        const c=conversation,t=data.threads.find(t=>t.id===c.id);
        body.append(button("Back",()=>{conversation=undefined;replyBody="";render();}),node("h3",c.subject));
        if(t)body.append(button("View profile",()=>userCard(t.peer)));
        for(const m of c.messages){const row=node("article","","social-item");row.append(node("strong",m.sender.name),node("small",timestamp(m.at)),node("p",m.body));body.append(row);}
        if(!t?.trash)body.append(input("Reply",replyBody,4000,v=>replyBody=v,true),button("Send reply",()=>void run(async()=>{await api("reply",{id:c.id,body:replyBody});replyBody="";conversation=await api("thread",{id:c.id});await refresh(false);}),busy));
        return;
      }
      if(tab==="Drafts"){list(body,data.drafts,"No drafts.",d=>{const row=node("article","","social-item");row.append(node("strong",d.subject||"Untitled draft"),node("p",d.to),button("Edit",()=>{compose={...d};render();}),button("Delete draft",()=>act("delete-draft",{id:d.id}),busy));return row;});return;}
      const rows=data.threads.filter(t=>tab==="Trash"?t.trash:!t.trash&&(tab==="Inbox"?t.incoming:t.outgoing));
      const result=node("div");
      function drawMail(){result.replaceChildren();list(result,rows.filter(t=>(t.subject+" "+t.peer.name+" "+t.preview).toLowerCase().includes(filter.toLowerCase())),"No mail in "+tab+".",t=>{
        const row=node("article","","social-item");row.append(node("strong",(t.unread?"● ":"")+t.subject),node("p",t.peer.name+" · "+timestamp(t.at)),node("p",t.preview),
          button("Open",()=>void run(async()=>{conversation=await api("thread",{id:t.id});await api("read",{id:t.id});await refresh(false);}),busy),
          button(t.unread?"Mark read":"Mark unread",()=>act(t.unread?"read":"unread",{id:t.id}),busy),button(t.trash?"Restore":"Trash",()=>act(t.trash?"restore":"trash",{id:t.id}),busy));return row;
      });}
      body.append(input("Search mail",filter,120,v=>{filter=v;page=0;drawMail();}),result);drawMail();
    }else{
      root.append(button("Mark all as read",()=>act("notices-read"),busy||!data.notices.some(n=>n.unread)));
      list(root,data.notices,"No notifications.",n=>{const row=node("article","","social-item");row.append(node("small",n.type+" · "+timestamp(n.at)),node("strong",(n.unread?"● ":"")+n.title),node("p",n.body));if(n.unread)row.append(button("Mark read",()=>act("notice-read",{id:n.id}),busy));return row;});
    }
  }
  // Poll only while the menu is visible; no background traffic from hidden tabs.
  if(typeof window!=="undefined"&&storage){
    const poll=()=>{if(!token||busy||polling||document.hidden||el("welcome").classList.contains("hidden"))return;polling=true;void refresh(false).then(()=>{
      if(section&&!compose&&!conversation&&!viewingUser&&!el(section+"-options").contains(document.activeElement))render();
    }).catch(()=>{/* explicit refresh reports service failure */}).finally(()=>{polling=false;});};
    window.setInterval(poll,15000);poll();
  }
  return {syncFriendPreference,api,
    async getProfilePosts(){if(!token)throw Error("Connect your profile to view posts.");return (await api<{posts:ProfilePost[]}>("community-profile-posts")).posts;},
    async getVisitors(){if(!token)throw Error("Connect your profile to the social service to see visitors.");return api<ProfileVisitor[]>("profile-visitors");},
    async getShareUrl(){if(!data){if(!token)throw Error("Connect your profile to the social service to share it.");await refresh(false);}if(!data)throw Error("Connect your profile first.");const url=new URL(location.pathname,location.origin);url.hash="/profile/"+encodeURIComponent(data.me.id);return url.href;},
    openShared(uid:string){generation++;section="friends";tab="Friends";error="";sharedTarget=uid;render();if(token)void run(()=>refresh(false));},
    open(next:Section){generation++;sharedTarget=undefined;section=next;tab=next==="friends"?"Friends":"Inbox";page=0;filter="";error="";target=null;compose=undefined;conversation=undefined;viewingUser=undefined;replyBody="";render();if(token)void run(()=>refresh(false));},
    close(){generation++;sharedTarget=undefined;section=undefined;compose=undefined;conversation=undefined;viewingUser=undefined;}};
}
