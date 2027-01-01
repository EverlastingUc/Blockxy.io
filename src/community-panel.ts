import {renderBio} from "./profile-bio-render";
import type {ProfilePost} from "./social-panel";
type Api=<T>(operation:string,input?:object)=>Promise<T>;
type User={id:string;name:string;address:string;presence:string};
type Post={id:string;owner:User;body:string;visibility:string;likes:number;liked:boolean;owned:boolean;comments:{owner:User;body:string}[]};
type Folder={id:string;name:string;visibility:string;posts:string[]};
type Extension={id:string;name:string;description:string;status:string;accent:string;enabled:boolean};
export function mountCommunity(api:Api){
  let generation=0;
  const node=(tag:string,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const button=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;};
  const input=(label:string,max:number,multi=false)=>{const field=document.createElement(multi?"textarea":"input");field.setAttribute("aria-label",label);field.placeholder=label;field.maxLength=max;return field;};
  const select=(label:string,values:string[])=>{const e=document.createElement("select");e.setAttribute("aria-label",label);for(const value of values){const opt=document.createElement("option");opt.value=value;opt.textContent=value;e.append(opt);}return e;};
  async function open(section:"community"|"extensions"|"public-profile"|"leaderboard",root:HTMLElement,uid?:string){
    const ticket=++generation;root.replaceChildren();root.className=section==="extensions"?"community-layout extension-manager":"community-layout";
    const message=node("p","Loading…");message.setAttribute("role","status");root.append(message);
    const live=()=>ticket===generation;
    let busy=false;
    const action=async(op:string,payload:object)=>{if(busy||!live())return;busy=true;try{await api(op,payload);if(live())void open(section,root,uid);}catch(e){if(live())message.textContent=e instanceof Error?e.message:"Request failed.";}finally{busy=false;}};
    const card=()=>{const c=node("article");c.className="community-card";return c;};
    try{
      if(section==="leaderboard"){message.textContent="No ranked game modes or verified leaderboards yet.";return;}
      if(section==="public-profile"){
        const preview=uid==="chatgpt-preview";
        const p=preview?{id:"Preview",name:"CHATGPT",address:"",presence:"online",bio:"Local profile preview.",languages:["English","Hindi"],links:{},art:"",posts:[] as ProfilePost[],folders:[],aboutArt:undefined,aboutBackground:undefined}
          :await api<User&{bio:string;languages:string[];links:Record<string,string>;art:string;aboutArt?:string;aboutBackground?:string;posts:ProfilePost[];folders:{name:string;posts:Post[]}[]}>("public-profile",{target:uid});if(!live())return;
        message.textContent=preview?"Local profile preview":"Public player profile";const c=card(),bio=node("div");bio.className="public-profile-bio";bio.setAttribute("data-about-background",p.aboutBackground==="plain"?"plain":"art");if(p.aboutArt&&/^\/profile-art\/[a-zA-Z0-9_-]+\.webp$/.test(p.aboutArt)){const img=document.createElement("img");img.src=p.aboutArt;img.alt="";img.setAttribute("aria-hidden","true");bio.append(img);}const bioText=node("p");renderBio(bioText,p.bio||"No bio yet.");bioText.tabIndex=0;bioText.setAttribute("aria-label","About me");bio.append(bioText);c.append(node("h2",p.name),node("p","UID: "+p.id),bio,node("p",p.languages.join(", ")||"No languages listed"),node("p",p.address),...(preview?[]:[button("Record my visit",()=>void api("profile-view",{target:uid}).then(()=>{message.textContent="Visit recorded.";},e=>{message.textContent=e.message;}))]));if(p.art&&/^\/profile-art\/[a-zA-Z0-9_-]+\.webp$/.test(p.art)){const art=document.createElement("img");art.src=p.art;art.alt="Earned profile artwork";art.style.maxWidth="100%";c.append(art);}for(const [platform,url] of Object.entries(p.links)){const link=document.createElement("a");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=platform;c.append(link);}root.append(c);
        const uploads=card();uploads.append(node("h3","Social posts"));for(const post of (p.posts??[])){const entry=card();entry.append(node("p",post.body),node("small",`${post.likes} likes · ${post.commentCount} comments`));uploads.append(entry);}if(!p.posts?.length)uploads.append(node("p","No public posts yet."));root.append(uploads);
        for(const f of p.folders){const c=card();c.append(node("h3",f.name));for(const post of f.posts)c.append(node("p",post.owner.name+" · "+post.body));root.append(c);}return;
      }
      if(section==="community"){
        const state=await api<{posts:Post[];folders:Folder[]}>("community-state");if(!live())return;message.textContent="";
        const composer=card(),body=input("Write a post",1000,true),vis=select("Post visibility",["public","private"]);composer.append(node("h3","Create post"),body,vis,button("Publish",()=>void action("community-post",{body:body.value,visibility:vis.value})));root.append(composer);
        const folders=card(),name=input("Folder name",50),fv=select("Folder visibility",["private","public"]);folders.append(node("h3","Collections"),name,fv,button("Create folder",()=>void action("community-folder",{name:name.value,visibility:fv.value})));
        for(const f of state.folders){const row=card();row.append(node("strong",f.name+" · "+f.visibility+" · "+f.posts.length+" saved"),button("Make "+(f.visibility==="public"?"private":"public"),()=>void action("community-folder-visibility",{id:f.id,visibility:f.visibility==="public"?"private":"public"})),button("Delete folder",()=>{if(confirm("Delete this folder? Posts will remain."))void action("community-folder-delete",{id:f.id});}));for(const id of f.posts){const post=state.posts.find(p=>p.id===id);if(post)row.append(node("p",post.body));}folders.append(row);}root.append(folders);
        for(const post of state.posts){const c=card();c.append(node("strong",post.owner.name+" · "+post.visibility),node("p",post.body));
          if(post.visibility==="public"){const comment=input("Write a comment",400);c.append(button((post.liked?"Unlike":"Like")+" · "+post.likes,()=>void action("community-like",{id:post.id})),...post.comments.map(x=>node("p",x.owner.name+": "+x.body)),comment,button("Comment",()=>void action("community-comment",{id:post.id,body:comment.value})));}
          for(const f of state.folders)c.append(button((f.posts.includes(post.id)?"Remove from ":"Save to ")+f.name,()=>void action("community-folder-save",{id:f.id,post:post.id})));
          if(post.owned)c.append(button("Delete post",()=>{if(confirm("Delete this post?"))void action("community-delete",{id:post.id});}));root.append(c);}
        if(!state.posts.length)root.append(node("p","No posts yet."));return;
      }
      const toolbar=node("div");toolbar.className="extension-toolbar";
      const search=input("Search extensions",100) as HTMLInputElement;search.type="search";
      const filters=select("Filter extensions",["All extensions","Enabled","Disabled","In review"]);
      search.disabled=filters.disabled=true;toolbar.append(search,filters);root.append(toolbar);
      const listing=node("div");listing.className="extension-grid";root.append(listing);
      const state=await api<{verified:boolean;rewards:number;items:Extension[]}>("extensions-state");if(!live())return;
      search.disabled=filters.disabled=false;
      message.textContent=state.verified?"Verified developer · rewards: "+state.rewards:"Only verified developers may submit extensions.";
      const active=state.items.find(x=>x.enabled&&x.status==="approved");document.body.dataset.extensionAccent=active?.accent??"";
      if(state.verified){const c=card(),name=input("Extension name",50),description=input("Description",250,true),accent=select("Profile accent",["mint","sky","violet"]);c.className+=" extension-submit";c.append(node("h3","Submit a profile accent extension"),name,description,accent,button("Submit for review",()=>void action("extension-submit",{name:name.value,description:description.value,accent:accent.value})));root.append(c);}
      function renderExtensions(){
        listing.replaceChildren();
        const query=search.value.trim().toLowerCase();
        const items=state.items.filter(e=>(e.name+" "+e.description).toLowerCase().includes(query)&&(
          filters.value==="Enabled"?e.enabled&&e.status==="approved":filters.value==="Disabled"? !e.enabled&&e.status==="approved":filters.value==="In review"? e.status!=="approved":true));
        for(const e of items){
          const c=card();c.className+=" extension-card";
          const top=node("div");top.className="extension-card-top";
          const icon=node("span","⬡");icon.className="extension-glyph";icon.setAttribute("data-accent",e.accent);icon.setAttribute("aria-hidden","true");
          const heading=node("div");heading.append(node("h3",e.name),node("span",e.status==="approved"?"Approved":e.status));top.append(icon,heading);
          const footer=node("div");footer.className="extension-card-footer";
          if(e.status==="approved"){
            const toggle=button(e.enabled?"Enabled":"Disabled",()=>void action("extension-toggle",{id:e.id}));
            toggle.className="extension-toggle";toggle.setAttribute("role","switch");toggle.setAttribute("aria-checked",String(e.enabled));toggle.setAttribute("aria-label","Enable "+e.name);
            footer.append(toggle);
          }else footer.append(node("span","Not available to enable"));
          c.append(top,node("p",e.description),footer);listing.append(c);
        }
        if(!items.length){const empty=node("div",state.items.length?"No matching extensions.":"No published extensions yet.");empty.className="extension-empty";listing.append(empty);}
      }
      search.addEventListener("input",renderExtensions);filters.addEventListener("change",renderExtensions);renderExtensions();
    }catch(e){if(live()){message.textContent=e instanceof Error?e.message:"Service unavailable.";if(section==="extensions"){const empty=node("div","Connect the social service to browse extensions.");empty.className="extension-empty";root.append(empty);}}}
  }
  return {open,close(){generation++;}};
}
