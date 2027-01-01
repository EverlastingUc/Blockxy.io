import {renderBio} from "./profile-bio-render";
import {activityDays} from "./profile-activity";
import {normalizeSocialLinks,SOCIAL_PLATFORMS} from "./profile-model";

export type PublicProfile = {
  id:string;name:string;address:string;presence:string;bio:string;languages:string[];
  links:Record<string,string>;art:string;aboutArt?:string;aboutBackground?:string;
  media?:{id:string;kind:"screenshot"|"video";purpose:"status"|"gallery";at:number}[];
  posts:{body:string;likes:number;commentCount:number}[];
  folders:{name:string;posts:{body:string}[]}[];
};

/** Capture the unhydrated dashboard once. No owner data or controls are copied to visitors. */
export function publicProfileRenderer() {
  const template=document.querySelector<HTMLElement>("#profile-overview")?.cloneNode?.(true) as HTMLElement|undefined;
  const node=(tag:string,text="")=>{const el=document.createElement(tag);el.textContent=text;return el;};
  return (root:HTMLElement,p:PublicProfile,preview=false,loadMedia?:(id:string)=>Promise<{mime:string;data:string}>)=>{
    if(!template){root.append(node("p","Profile layout unavailable."));return;}
    root.replaceChildren();
    const frame=template.cloneNode(true) as HTMLElement;
    const get=<T extends HTMLElement=HTMLElement>(id:string)=>frame.querySelector<T>("#"+id);
    const set=(id:string,value:string)=>{const el=get(id);if(el)el.textContent=value;};
    const remove=(id:string)=>get(id)?.remove();
    for(const id of ["profile-edit","profile-about-background","profile-manage-social","profile-visitors"])remove(id);
    set("profile-display-name",p.name);set("profile-uid",p.id);
    set("profile-mail-address",p.address||"Not assigned");
    const presence=get("profile-presence-wrap");
    if(presence){const state=["online","idle","dnd","offline"].includes(p.presence)?p.presence:"offline";presence.dataset.presence=state;presence.setAttribute("aria-label",state);presence.title=state;}
    const bio=get("profile-bio-display");if(bio)renderBio(bio,p.bio||"No bio yet.");
    set("profile-language-display",p.languages.join(", ")||"None selected");
    const safeArt=(s:string|undefined)=>!!s&&/^\/profile-art\/[a-zA-Z0-9_-]+\.webp$/.test(s);
    const about=get<HTMLImageElement>("profile-about-art");
    frame.dataset.aboutBackground=p.aboutBackground==="plain"?"plain":"art";
    if(about&&safeArt(p.aboutArt)){about.src=p.aboutArt!;about.hidden=false;}
    const cover=get<HTMLImageElement>("profile-cover-image");
    if(cover&&safeArt(p.art)){cover.src=p.art;cover.hidden=false;set("profile-cover-name","Event cover");}
    set("profile-status-summary","No public status");
    set("profile-game-day-summary","Not recorded yet");
    set("profile-community-summary",p.posts.length? p.posts.length+" public posts":"No public posts yet.");
    const postPreview=get("profile-community-preview");
    if(postPreview&&p.posts.length){postPreview.textContent=p.posts[0].body;postPreview.hidden=false;}
    const badge=frame.querySelector<HTMLElement>(".profile-xp-badge");
    if(badge){badge.title="Level 1";badge.setAttribute("aria-label","Level 1");}
    const grid=get("profile-activity-grid");
    if(grid)for(const day of activityDays({})){const cell=node("span");cell.dataset.level="0";cell.title=day.date+": 0 games";grid.append(cell);}
    const links=normalizeSocialLinks(p.links),list=get("profile-social-list");
    let count=0;
    for(const platform of SOCIAL_PLATFORMS){
      const button=get<HTMLButtonElement>("profile-"+platform.toLowerCase()),url=links[platform];
      if(!button)continue;
      button.hidden=!url;
      if(url){count++;button.dataset.linked="true";button.onclick=()=>window.open(url,"_blank","noopener,noreferrer");}
    }
    if(list)list.dataset.count=String(count);
    const empty=get("profile-social-empty");if(empty)empty.hidden=count>0;
    const panel=node("section");panel.className="public-profile-detail";panel.hidden=true;
    const show=(title:string,lines:string[])=>{
      panel.replaceChildren();const back=node("button","Back") as HTMLButtonElement;back.type="button";
      back.onclick=()=>{panel.hidden=true;frame.hidden=false;};
      panel.append(back,node("h3",title),...lines.map(line=>node("p",line)));
      frame.hidden=true;panel.hidden=false;
    };
    const details:Record<string,[string,string[]]>={
      "profile-history":["Match history",["No matches recorded."]],
      "profile-honor":["Honor score",["Not rated yet."]],
      "profile-game-day":["Game Day",["Not recorded yet."]],
      "profile-gallery-card":["Gallery",["No public captures available."]],
      "profile-wishlist":["Wishlist",["No items available."]],
      "profile-title-card":["Title",["No title equipped."]],
      "profile-achievements":["Achievements",["No achievements unlocked."]],
      "profile-trophies":["Trophies",["No trophies unlocked."]],
      "profile-medals":["Medals",["No medals unlocked."]],
      "profile-emblem":["Emblem",["No emblem equipped."]],
      "profile-status-card":["Status",["No public status."]],
      "profile-backgrounds":["Cover",[safeArt(p.art)?"Event cover":"None equipped."]],
      "profile-stats":["Stats",["No gameplay stats yet."]],
      "profile-community-posts":["Social",p.posts.length?p.posts.map(x=>x.body+" · "+x.likes+" likes · "+x.commentCount+" comments"):["No public posts yet."]]
    };
    const media=p.media??[];
    const status=media.find(m=>m.purpose==="status");
    if(status){
      set("profile-status-summary","Public status");
      if(loadMedia)void loadMedia(status.id).then(result=>{
        if(!["image/png","video/webm","video/mp4"].includes(result.mime)||!/^[A-Za-z0-9+/]+={0,2}$/.test(result.data))return;
        const mediaElement=status.kind==="video"?get<HTMLVideoElement>("profile-status-video"):get<HTMLImageElement>("profile-status-thumb");
        if(mediaElement){mediaElement.src="data:"+result.mime+";base64,"+result.data;mediaElement.hidden=false;}
      }).catch(()=>undefined);
    }
    const showMedia=async(items:typeof media,title:string)=>{
      show(title,items.length?[]:["No public captures available."]);
      for(const item of items){
        const button=node("button",item.kind==="video"?"View video":"View screenshot") as HTMLButtonElement;
        button.onclick=async()=>{
          try{
            if(!loadMedia)throw Error("Media unavailable.");
            const result=await loadMedia(item.id);
            if(!["image/png","video/webm","video/mp4"].includes(result.mime)||!/^[A-Za-z0-9+/]+={0,2}$/.test(result.data))throw Error("Invalid media.");
            const mediaElement=document.createElement(item.kind==="video"?"video":"img");
            mediaElement.src="data:"+result.mime+";base64,"+result.data;
            if(mediaElement instanceof HTMLVideoElement)mediaElement.controls=true;
            else mediaElement.setAttribute("alt","Public screenshot");
            mediaElement.style.maxWidth="100%";panel.append(mediaElement);
          }catch(e){panel.append(node("p",e instanceof Error?e.message:"Media unavailable."));}
        };panel.append(button);
      }
    };
    for(const [id,[title,lines]] of Object.entries(details)){const button=get<HTMLButtonElement>(id);if(button)button.onclick=()=>{if(id==="profile-status-card")void showMedia(status?[status]:[],title);else if(id==="profile-gallery-card")void showMedia(media.filter(m=>m.purpose==="gallery"),title);else show(title,lines);};}
    const copy=(id:string,value:string)=>{const b=get<HTMLButtonElement>(id);if(b){b.disabled=!value||preview;b.onclick=()=>{void navigator.clipboard?.writeText(value);};}};
    copy("profile-copy-uid",p.id);copy("profile-copy-mail",p.address);
    const share=get<HTMLButtonElement>("profile-share");if(share){share.disabled=preview;share.onclick=()=>{const url=new URL(location.pathname,location.origin);url.hash="/profile/"+encodeURIComponent(p.id);void navigator.clipboard?.writeText(url.href);};}
    // Use data attributes for styling and lookup without duplicating dashboard IDs.
    for(const el of [frame,...frame.querySelectorAll<HTMLElement>("[id]")]){
      if(el.id){el.dataset.profileId=el.id;el.removeAttribute("id");}
      for(const attr of ["aria-controls","aria-describedby","aria-labelledby"])el.removeAttribute(attr);
    }
    frame.classList.add("public-profile-overview");
    root.append(frame,panel);
  };
}
