import {renderProfileLevel} from "./profile-level";
import {bioLength,bioValid,BIO_SOURCE_LIMIT} from "./profile-markdown.mjs";
import {renderBio} from "./profile-bio-render";
import {activityDays,activityLevel,readActivity} from "./profile-activity";
import type {ProfileVisitor,ProfilePost} from "./social-panel";
import {MAX_GALLERY_BYTES,MAX_GALLERY_COUNT,type CaptureLibrary} from "./profile-captures";
import {readFirstPlay,nextGameDay} from "./profile-game-day";
import {emptyProfile, readProfile, validateProfile, writeProfile, type LocalProfile} from "./menu-data";
import {
  BIO_LIMIT, insertBioEmoji, PRESENCE_NAMES, SOCIAL_PLATFORMS, filterCaptures, normalizeLanguages, normalizeSocialLink,
  usernameError, type CaptureFilter, type ProfileCapture, type ProfileLanguage, type SocialPlatform,
} from "./profile-model";

type ProfilePanelOptions = {
  storage?: Pick<Storage, "getItem" | "setItem">;
  isActive: () => boolean;
  /** Optional read-only capture provider. The game uses its persistent camera library. */
  getCaptures?: () => readonly ProfileCapture[];
  captureLibrary?: CaptureLibrary;
  mediaAction?:<T>(op:string,input?:object)=>Promise<T>;
  getVisitors?:()=>Promise<ProfileVisitor[]>;
  getPosts?:()=>Promise<ProfilePost[]>;
  getShareUrl?:()=>Promise<string>;
  getArt?:()=>Promise<{items:{id:string;name:string;image:string}[];selected:string;aboutSelected?:string}>;
  selectArt?:(id:string)=>Promise<unknown>;
  selectAboutArt?:(id:string)=>Promise<unknown>;
};

type ExtraId="about-background"|"title-card"|"emblem"|"history"|"honor"|"wishlist"|"visitors"|"share"|"backgrounds";
type DetailId = ExtraId | "achievements" | "trophies" | "medals" | "stats" | "status-card" | "gallery-card" | "mail" | "game-day" | "community-posts";
const details: ReadonlyArray<readonly [DetailId, string, string]> = [
  ["achievements", "Achievements", "Track your gameplay milestones here."],
  ["trophies", "Trophies", "Your earned trophies will appear here."],
  ["medals", "Medals", "Your earned medals will appear here."],
  ["stats", "Stats", "Gameplay stats will be available when game modes are connected."],
  ["status-card", "Status", "Only captures from the in-game camera can appear here."],
  
  ["game-day", "Game Day", "Your yearly celebration begins on the anniversary of your first play."],
];
const detailPanels = ["stats", "collection", "gallery", "mail", "game-day", "social", "extra"] as const;

export function mountProfilePanel(options: ProfilePanelOptions) {
  const levelBadge = document.querySelector<HTMLElement>(".profile-xp-badge");
  if (levelBadge?.style) renderProfileLevel(levelBadge, 1, 0);
  const element = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>("#" + id)!;
  const name = element<HTMLInputElement>("profile-name"), bio = element<HTMLTextAreaElement>("profile-bio");
  const language = element<HTMLSelectElement>("profile-language"), presence = element<HTMLSelectElement>("profile-presence");
  const status = element("profile-status"), edit = element<HTMLButtonElement>("profile-edit");
  const overview = element("profile-overview"), editor = element("profile-editor"), detail = element("profile-detail-view");
  const avatar = element<HTMLImageElement>("avatar-image");
  const socialInput = element<HTMLInputElement>("profile-social-url");
  const socialVisit = element<HTMLAnchorElement>("profile-social-visit");
  const captureImage = element<HTMLImageElement>("profile-capture-image");
  const captureVideo = element<HTMLVideoElement>("profile-capture-video");
  let profile = options.storage ? readProfile(options.storage) : {...emptyProfile};
  let editing = false;
  let managingSocial = false;
  let draftLanguages: ProfileLanguage[] = [];
  let detailOpener: HTMLButtonElement | undefined;
  let activeDetail: DetailId | "social" | undefined;
  let activePlatform: SocialPlatform | undefined;
  let captureUrl: string | undefined;
  let captureOpener: HTMLButtonElement | undefined;
  let previewCapture: ProfileCapture | undefined;
  let galleryFilter: CaptureFilter = "all";
  let galleryItems: readonly ProfileCapture[] = [];
  let galleryLoading = false;
  let galleryError = "";
  let galleryGeneration = 0;
  let mutationBusy = false;
  let deleteConfirm = false;
  let statusUrl: string | undefined;
  let extraTicket=0;
  let postsTicket=0;

  async function refreshProfilePosts() {
    const ticket=++postsTicket;
    const summary=element("profile-community-summary"),preview=element("profile-community-preview");
    summary.textContent="Checking posts…";preview.hidden=true;preview.textContent="";
    try {
      if(!options.getPosts)throw Error("Connect your profile to view posts.");
      const posts=await options.getPosts();
      if(ticket!==postsTicket||!options.isActive())return;
      summary.textContent=posts.length ? `${posts.length} post${posts.length===1?"":"s"} · ${posts[0].visibility==="private"?"Private":"Public"}` : "No posts yet.";
      if(posts.length){preview.textContent=posts[0].body;preview.hidden=false;}
    } catch(error) {
      if(ticket===postsTicket&&options.isActive())summary.textContent=error instanceof Error?error.message:"Posts unavailable.";
    }
  }

  function renderAvatar() {
    avatar.hidden = !profile.avatar;
    if (profile.avatar) avatar.src = profile.avatar;
    else avatar.removeAttribute("src");
  }
  avatar.addEventListener("error", () => { avatar.hidden = true; });
  renderAvatar();

  function report(message: string) { status.textContent = message; }
  function updateBioCount() { element("profile-bio-count").textContent = `${bioLength(bio.value)} / ${BIO_LIMIT}`; }
  function renderLanguages() {
    const chips = element("profile-language-chips");
    chips.replaceChildren();
    for (const item of draftLanguages) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = item + " ×";
      chip.setAttribute("aria-label", "Remove " + item);
      chip.addEventListener("click", () => {
        draftLanguages = draftLanguages.filter(value => value !== item);
        renderLanguages();
        element<HTMLButtonElement>("profile-language-add").focus?.();
      });
      chips.append(chip);
    }
    language.value = "";
  }
  function renderProfile() {
    element("profile-display-name").textContent = profile.name || "Choose a username";
    renderBio(element("profile-bio-display"),profile.bio || "No bio yet.");
    element("profile-language-display").textContent = profile.languages?.join(", ") || "None selected";
    const presenceIcon=element("profile-presence-wrap");
    const presenceName=profile.presence ? PRESENCE_NAMES[profile.presence] : "Offline";
    presenceIcon.hidden=false;
    presenceIcon.setAttribute("data-presence",profile.presence??"offline");
    presenceIcon.setAttribute("aria-label",presenceName);
    presenceIcon.setAttribute("title", profile.presence ? presenceName+" (preferred)" : presenceName);
    element("profile-presence-display").textContent=presenceName;
    name.value = profile.name;
    bio.value = profile.bio ?? "";
    presence.value = profile.presence ?? "";
    draftLanguages = [...(profile.languages ?? [])];
    renderLanguages();
    updateBioCount();
    name.removeAttribute("aria-invalid");
    const count=SOCIAL_PLATFORMS.filter(platform=>!!profile.socialLinks?.[platform]).length;
    element("profile-social-list").setAttribute("data-count",String(managingSocial?SOCIAL_PLATFORMS.length:count));
    element("profile-social-empty").hidden=managingSocial||count>0;
    element("profile-manage-social").setAttribute("aria-expanded",String(managingSocial));
    element("profile-manage-social").textContent=managingSocial?"✓":"+";
    for (const platform of SOCIAL_PLATFORMS) {
      const button = element("profile-" + platform.toLowerCase());
      const linked = !!profile.socialLinks?.[platform];
      button.hidden=!managingSocial&&!linked;
      button.setAttribute("data-linked", String(linked));
      button.setAttribute("aria-label", platform + (linked ? " — saved link" : " — not linked"));
    }
  }

  function setEditing(value: boolean) {
    editing = value;
    overview.setAttribute("data-editing",String(value));
    overview.hidden = value;
    editor.hidden = !value;
    if (value) detail.hidden = true;
    for (const id of ["profile-name-editor", "profile-bio-editor", "profile-language-editor", "profile-edit-actions"])
      element(id).hidden = !value;
    edit.hidden = value;
    element("profile-bio-display").hidden = value;
    element("profile-language-display").hidden = value;
    if (!value) {renderProfile();element("profile-emoji-picker").hidden=true;element("profile-emoji-toggle").setAttribute("aria-expanded","false");}
  }

  function persist(next: LocalProfile): boolean {
    if (!options.storage || !writeProfile(options.storage, next)) return false;
    profile = next;
    return true;
  }

  function closePreview() {
    if (captureUrl) {
      captureVideo.pause?.();
      captureVideo.removeAttribute("src");
      captureVideo.load?.();
      captureImage.removeAttribute("src");
      URL.revokeObjectURL(captureUrl);
    }
    captureImage.hidden = captureVideo.hidden = true;
    element("profile-capture-preview").hidden = true;
    captureUrl = undefined;
    captureOpener = undefined;
    previewCapture = undefined;
    deleteConfirm = false;
  }
  function showOverview() {
    extraTicket++;
    closePreview();
    activeDetail = activePlatform = undefined;
    overview.hidden = false;
    editor.hidden = true;
    detail.hidden = true;
    for (const panel of detailPanels) element("profile-detail-" + panel).hidden = true;
  }
  function openDetail(button: HTMLButtonElement, id: DetailId | "social", heading: string, description: string) {
    if (!options.isActive()) return false;
    if (editing) { report("Save or cancel your edits first."); return false; }
    report("");
    extraTicket++;
    closePreview();
    detailOpener = button;
    activeDetail = id;
    activePlatform = undefined;
    overview.hidden = true;
    editor.hidden = true;
    detail.hidden = false;
    element("profile-detail-title").textContent = heading;
    element("profile-detail-message").textContent = description;
    for (const panel of detailPanels) element("profile-detail-" + panel).hidden = true;
    element("profile-back").focus?.();
    return true;
  }
  function setPressed(prefix: string, choices: readonly string[], selected: string) {
    for (const choice of choices) element(prefix + choice).setAttribute("aria-pressed", String(choice === selected));
  }
  function renderCollection(filter = "all") {
    if (!activeDetail || !["achievements", "trophies", "medals"].includes(activeDetail)) return;
    const isAchievements = activeDetail === "achievements";
    element("profile-detail-collection").hidden = false;
    element("profile-collection-filters").hidden = !isAchievements;
    setPressed("profile-collection-", ["all", "earned", "locked"], filter);
    element("profile-collection-empty-title").textContent = isAchievements
      ? (filter === "earned" ? "No unlocked achievements" : filter === "locked" ? "No locked achievements" : "No achievements yet")
      : `No ${activeDetail} yet`;
    element("profile-collection-empty-text").textContent = isAchievements
      ? "Achievement definitions and progress will appear once gameplay achievements are available."
      : "Earned rewards will be listed here when the reward system is available.";
  }
  function applyArt(image?:string,name?:string){
    const cover=element<HTMLImageElement>("profile-cover-image");
    const valid=!!image&&/^\/profile-art\/[a-zA-Z0-9_-]+\.webp$/.test(image);
    cover.hidden=!valid;
    if(valid)cover.src=image!;else cover.removeAttribute("src");
    element("profile-cover-name").textContent=valid?(name||"Event cover"):"None equipped";
  }
  const aboutKey="blockxy.profile.about-background.v1";
  let localAbout:string|undefined;
  try{localAbout=options.storage?.getItem(aboutKey)??undefined;}catch{/* Storage unavailable. */}
  function applyAboutArt(image?:string, selection=""){
    element("profile-overview").setAttribute("data-about-background",selection==="plain"?"plain":"art");
    const art=element<HTMLImageElement>("profile-about-art");
    const valid=!!image&&/^\/profile-art\/[a-zA-Z0-9_-]+\.webp$/.test(image);
    art.hidden=!valid;
    if(valid)art.src=image!;else art.removeAttribute("src");
  }
  element("profile-about-art").addEventListener("error",()=>applyAboutArt());
  function renderActivity(){
    const data=readActivity(options.storage),days=activityDays(data),total=days.reduce((sum,day)=>sum+day.count,0);
    const grid=element("profile-activity-grid");grid.replaceChildren();
    for(const day of days){
      const cell=document.createElement("span");cell.setAttribute("data-level",String(activityLevel(day.count)));
      const label=day.date+": "+day.count+" games played";cell.setAttribute("title",label);cell.setAttribute("aria-label",label);grid.append(cell);
    }
    element("profile-games-played").textContent=String(total);
  }
  function renderGameDay() {
    const first = options.storage ? readFirstPlay(options.storage) : undefined;
    element("profile-first-play").textContent = first ?? "Not recorded yet.";
    element("profile-next-game-day").textContent = first ? nextGameDay(first) ?? "Unavailable" : "Available after the first play date is recorded.";
    element("profile-game-day-summary").textContent = first ? nextGameDay(first) ?? "Unavailable" : "Not recorded yet";
  }
  function releaseStatusPreview(){
    const image=element<HTMLImageElement>("profile-status-thumb"),video=element<HTMLVideoElement>("profile-status-video");
    image.hidden=video.hidden=true;
    if(statusUrl){
      video.pause?.();video.removeAttribute("src");video.load?.();image.removeAttribute("src");
      URL.revokeObjectURL(statusUrl);statusUrl=undefined;
    }
  }
  function renderStatusSummary() {
    releaseStatusPreview();
    const published=galleryItems.filter(item=>item.purpose==="status"&&item.published&&Date.now()-(item.publishedAt??0)<86400000);
    const count = published.length;
    if(count&&!galleryLoading&&!galleryError){
      const latest=published[0];
      statusUrl=URL.createObjectURL(latest.blob);
      const media=latest.kind==="video"?element<HTMLVideoElement>("profile-status-video"):element<HTMLImageElement>("profile-status-thumb");
      media.src=statusUrl;media.hidden=false;
    }
    element("profile-status-summary").textContent = galleryLoading ? "Checking camera gallery…" : galleryError ? "Camera gallery unavailable" :
      count ? `${count} local status${count===1?"":"es"}` : "No active status";
  }
  async function refreshGallery() {
    if(!options.captureLibrary)return;
    const generation=++galleryGeneration;
    galleryLoading=true;galleryError="";renderStatusSummary();
    if((activeDetail==="status-card"||activeDetail==="gallery-card"))renderGallery(galleryFilter);
    try{
      const items=await options.captureLibrary.list();
      if(generation!==galleryGeneration||!options.isActive())return;
      galleryItems=items;
    }catch{
      if(generation!==galleryGeneration||!options.isActive())return;
      galleryItems=[];galleryError="Could not read camera gallery.";
    }
    if(generation!==galleryGeneration||!options.isActive())return;
    galleryLoading=false;renderStatusSummary();
    if((activeDetail==="status-card"||activeDetail==="gallery-card"))renderGallery(galleryFilter);
  }
  function showCapture(capture: ProfileCapture, button: HTMLButtonElement) {
    closePreview();
    captureOpener = button;previewCapture=capture;
    captureUrl = URL.createObjectURL(capture.blob);
    const isVideo = capture.kind === "video";
    const media = isVideo ? captureVideo : captureImage;
    media.src = captureUrl;
    media.hidden = false;
    element("profile-capture-title").textContent = isVideo ? "Video preview" : "Screenshot preview";
    element("profile-capture-preview").hidden = false;
    const publish=element<HTMLButtonElement>("profile-capture-publish"),remove=element<HTMLButtonElement>("profile-capture-delete");
    const share=element<HTMLButtonElement>("profile-capture-share"),unshare=element<HTMLButtonElement>("profile-capture-unshare");
    share.hidden=unshare.hidden=!options.mediaAction;
    remove.hidden=!options.captureLibrary;publish.hidden=!options.captureLibrary||capture.purpose!=="status";
    publish.disabled=remove.disabled=mutationBusy;
    publish.textContent=capture.published?"Unpublish local status":"Publish 24h status";
    remove.textContent="Delete capture";
    element("profile-capture-feedback").textContent=capture.published?"Visible locally for 24 hours after publishing.":"";
    element("profile-capture-close").focus?.();
  }
  function renderGallery(filter: CaptureFilter = "all") {
    if (activeDetail !== "status-card" && activeDetail !== "gallery-card") return;
    galleryFilter=filter;
    element("profile-gallery-published").hidden=activeDetail==="gallery-card";
    closePreview();
    element("profile-detail-gallery").hidden = false;
    setPressed("profile-gallery-", ["all", "screenshot", "video", "published"], filter);
    const list = element("profile-gallery-list");
    list.replaceChildren();
    const all=options.captureLibrary ? galleryItems : options.getCaptures?.() ?? [];
    const captures = filterCaptures(all.filter(item=>activeDetail==="status-card"?item.purpose==="status":item.purpose!=="status"), filter).filter(item=>filter!=="published"||Date.now()-(item.publishedAt??0)<86400000);
    element("profile-gallery-usage").textContent=options.captureLibrary&&!galleryLoading&&!galleryError
      ? `${all.length} / ${MAX_GALLERY_COUNT} captures · ${(all.reduce((sum,item)=>sum+item.blob.size,0)/1048576).toFixed(1)} / ${MAX_GALLERY_BYTES/1048576} MiB local storage` : "";
    const empty = element("profile-gallery-empty");
    empty.hidden = !galleryLoading&&!galleryError&&captures.length > 0;
    empty.textContent = galleryLoading?"Loading camera gallery…":galleryError||(
      filter === "screenshot" ? "No screenshots yet." : filter === "video" ? "No videos yet." : filter==="published"?"No local statuses yet.":"No camera captures yet.");
    if(galleryLoading||galleryError)return;
    for (const capture of captures) {
      const button = document.createElement("button");
      button.type = "button";
      const date = capture.capturedAt === undefined ? "" : " · " + new Date(capture.capturedAt).toLocaleString();
      button.textContent = (capture.kind === "video" ? "Video" : "Screenshot") + date + (capture.published?" · Local status":"");
      button.addEventListener("click", () => { if ((activeDetail === "status-card" || activeDetail === "gallery-card") && options.isActive()) showCapture(capture, button); });
      list.append(button);
    }
  }
  async function mutateCapture(remove=false){
    const library=options.captureLibrary,item=previewCapture;
    if(!library||!item||mutationBusy||!options.isActive()||activeDetail!=="status-card")return;
    if(remove&&!deleteConfirm){
      deleteConfirm=true;element("profile-capture-delete").textContent="Confirm deletion";
      element("profile-capture-feedback").textContent="Delete this capture and its local status? Click Confirm deletion to proceed.";
      return;
    }
    mutationBusy=true;
    const generation=galleryGeneration;
    for(const id of ["profile-capture-publish","profile-capture-delete"])element<HTMLButtonElement>(id).disabled=true;
    try{
      if(remove)await library.remove(item.id);
      else await library.publish(item.id,!item.published);
      if(generation!==galleryGeneration||!options.isActive())return;
      element("profile-gallery-feedback").textContent=remove?"Capture deleted.":item.published?"Local status unpublished.":"Status published on this browser only.";
      await refreshGallery();
    }catch(error){
      if(generation===galleryGeneration&&options.isActive())element("profile-gallery-feedback").textContent=error instanceof Error?error.message:"Could not update capture.";
    }finally{
      mutationBusy=false;
      if(options.isActive())for(const id of ["profile-capture-publish","profile-capture-delete"])element<HTMLButtonElement>(id).disabled=false;
    }
  }
  function renderMail(tab: "inbox" | "sent" = "inbox") {
    if (activeDetail !== "mail") return;
    element("profile-detail-mail").hidden = false;
    setPressed("profile-mail-", ["inbox", "sent"], tab);
    element("profile-mail-title").textContent = tab === "inbox" ? "Inbox" : "Sent";
  }
  function renderSocial() {
    if (!activePlatform) return;
    const url = profile.socialLinks?.[activePlatform] ?? "";
    socialInput.value = url;
    socialVisit.hidden = !url;
    if (url) socialVisit.setAttribute("href", url);
    else socialVisit.removeAttribute("href");
    element<HTMLButtonElement>("profile-social-remove").disabled = !url;
    element("profile-social-feedback").textContent = "";
  }
  function saveSocial(remove = false) {
    if (activeDetail !== "social" || !activePlatform || !options.isActive()) return;
    const feedback = element("profile-social-feedback");
    const link = remove ? undefined : normalizeSocialLink(activePlatform, socialInput.value);
    if (!remove && !link) {
      feedback.textContent = `Enter a valid HTTPS ${activePlatform} profile URL.`;
      return;
    }
    const socialLinks = {...profile.socialLinks};
    if (link) socialLinks[activePlatform] = link;
    else delete socialLinks[activePlatform];
    if (!persist(validateProfile({...profile, socialLinks}))) {
      feedback.textContent = "Could not save link. Check browser storage.";
      return;
    }
    renderProfile();
    renderSocial();
    feedback.textContent = remove ? "Link removed." : "Link saved on this browser.";
  }

  const extraLabels:Record<ExtraId,string>={"about-background":"About me background","title-card":"Title",emblem:"Emblem",history:"Match history",honor:"Honor score",wishlist:"Wishlist",visitors:"Visitors",share:"Share profile",backgrounds:"Cover collection"};
  async function showExtra(id:ExtraId,button:HTMLButtonElement){
    if(!openDetail(button,id,extraLabels[id],""))return;
    const root=element("profile-detail-extra");root.hidden=false;root.replaceChildren();
    const node=(tag:string,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
    const addButton=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;};
    const ticket=extraTicket,valid=()=>ticket===extraTicket&&options.isActive()&&activeDetail===id;
    const messages:Partial<Record<ExtraId,string>>={"title-card":"No titles unlocked.",emblem:"No emblems unlocked.",history:"No matches recorded. Match history will appear when competitive modes are available.",honor:"Honor score is not rated yet.",wishlist:"No items in your wishlist."};
    if(id==="backgrounds"||id==="about-background"){
      const isAbout=id==="about-background";
      root.append(node("p",isAbout?"Choose the original landscape, matching profile card color, or an earned event background. The main profile landscape stays unchanged.":"Covers are earned by completing official event missions. The original profile landscape is permanent."));
      const result=node("div");root.append(result);
      let busy=false;
      const choose=async(selection:string,image?:string,name?:string)=>{
        if(busy)return;
        busy=true;
        const builtin=isAbout&&(selection===""||selection==="plain");
        try{
          if(builtin){
            localAbout=selection;
            try{options.storage?.setItem(aboutKey,selection);}catch{/* Session choice still works. */}
            applyAboutArt(undefined,selection);
          }
          const select=isAbout?options.selectAboutArt:options.selectArt;
          if(!select)throw Error("Artwork selection unavailable.");
          await select(selection);
          if(isAbout){localAbout=undefined;try{options.storage?.setItem(aboutKey,"remote");}catch{/* Ignore storage failure. */}}
          if(!valid())return;
          if(isAbout)applyAboutArt(image,selection);else applyArt(image,name);
          result.append(node("p",isAbout?"About me background updated.":"Cover updated."));
        }catch(e){if(valid())result.append(node("p",builtin?"Background applied on this device.":e instanceof Error?e.message:"Could not select artwork."));}
        finally{busy=false;}
      };
      if(isAbout){
        result.append(addButton("Legendary landscape",()=>void choose("")));
        result.append(addButton("No background",()=>void choose("plain")));
      }
      try{
        if(!options.getArt)throw Error("Artwork collection unavailable.");
        const art=await options.getArt();if(!valid())return;
        if(!isAbout)result.append(addButton("Unequip cover",()=>void choose("")));
        for(const item of art.items)result.append(addButton(item.name,()=>void choose(item.id,item.image,item.name)));
        if(!art.items.length&&!isAbout)result.append(node("p","No event covers unlocked."));
      }catch(e){if(valid()&&!isAbout)result.textContent=e instanceof Error?e.message:"Collection unavailable.";}

    }
    else if(id==="visitors"){
      root.append(node("p","Only signed-in players who explicitly open your profile are listed. Self-visits are excluded."));
      const result=node("div","Loading visitors…");root.append(result);
      try{const visitors=await options.getVisitors?.()??[];if(!valid())return;result.replaceChildren();if(!visitors.length)result.append(node("p","No profile visitors yet."));
        for(const visit of visitors){const row=node("article");row.className="profile-visitor-row";row.append(node("strong",visit.user.name),node("span",new Date(visit.at).toLocaleString()+" · "+visit.count+" visit"+(visit.count===1?"":"s")));result.append(row);}
      }catch(error){if(valid())result.textContent=error instanceof Error?error.message:"Could not load visitors.";}
    }else if(id==="share"){
      const result=node("p","Preparing profile link…");root.append(result);
      try{
        if(!options.getShareUrl)throw Error("Connect your profile to share it.");
        const url=await options.getShareUrl();if(!valid())return;
        const code=await import("qrcode");const image=await code.toDataURL(url,{width:256,margin:4,errorCorrectionLevel:"M"});if(!valid())return;
        const qr=document.createElement("img");qr.className="profile-qr";qr.src=image;qr.alt="QR code for your profile link";
        const link=document.createElement("input");link.value=url;link.readOnly=true;link.setAttribute("aria-label","Profile share link");
        result.textContent="Only your public player identity is shared. The social service must be available.";
        const feedback=node("p");feedback.setAttribute("role","status");
        root.append(qr,link,addButton("Copy link",()=>{void navigator.clipboard.writeText(url).then(()=>feedback.textContent="Link copied.",()=>feedback.textContent="Copy the link manually.");}),feedback);
        if(typeof navigator.share==="function")root.append(addButton("Share",()=>{void navigator.share({title:"Blockxy profile",url}).catch(()=>undefined);}));
      }catch(error){if(valid())result.textContent=error instanceof Error?error.message:"Could not create profile link.";}
    }else root.append(node("p",messages[id]??""));
  }
  for(const id of Object.keys(extraLabels) as ExtraId[]){const button=element<HTMLButtonElement>("profile-"+id);button.addEventListener("click",()=>void showExtra(id,button));}
  const galleryButton=element<HTMLButtonElement>("profile-gallery-card");galleryButton.addEventListener("click",()=>{
    if(!openDetail(galleryButton,"gallery-card","Gallery","Captures taken with the in-game camera only."))return;
    element("profile-gallery-feedback").textContent="";renderGallery();if(!galleryLoading)void refreshGallery();
  });
  const postsButton=element<HTMLButtonElement>("profile-community-posts");
  postsButton.addEventListener("click",async()=>{
    if(!openDetail(postsButton,"community-posts","Social","Your published Blockxy Social posts. Private posts are visible only to you."))return;
    const ticket=extraTicket,root=element("profile-detail-extra");
    root.hidden=false;root.replaceChildren();
    const message=document.createElement("p");message.textContent="Loading posts…";message.setAttribute("role","status");root.append(message);
    try{
      if(!options.getPosts)throw Error("Connect your profile to view posts.");
      const posts=await options.getPosts();
      if(ticket!==extraTicket||!options.isActive())return;
      message.textContent=posts.length?`${posts.length} post${posts.length===1?"":"s"}`:"No posts yet.";
      for(const post of posts){
        const card=document.createElement("article");card.className="profile-card profile-post-item";
        const meta=document.createElement("small");meta.textContent=(post.visibility==="private"?"Private":"Public")+" · "+new Date(post.at).toLocaleDateString();
        const body=document.createElement("p");body.textContent=post.body;
        const counts=document.createElement("small");counts.textContent=`${post.likes} likes · ${post.commentCount} comments`;
        card.append(meta,body,counts);root.append(card);
      }
    }catch(error){if(ticket===extraTicket&&options.isActive())message.textContent=error instanceof Error?error.message:"Posts unavailable.";}
  });
  edit.addEventListener("click", () => {
    if (!options.isActive()) return;
    renderProfile();
    report("");
    setEditing(true);
    name.focus?.();
  });
  element("profile-cancel").addEventListener("click", () => {
    setEditing(false);
    report("");
    edit.focus?.();
  });
  name.addEventListener("input", () => { name.removeAttribute("aria-invalid"); report(""); });
  bio.addEventListener("input", ()=>{if(bio.value.length>BIO_SOURCE_LIMIT)bio.value=bio.value.slice(0,BIO_SOURCE_LIMIT);if(!/[\\*_~`]/.test(bio.value)&&bioLength(bio.value)>BIO_LIMIT)bio.value=Array.from(bio.value).slice(0,BIO_LIMIT).join("");updateBioCount();});
  const emojiPicker=element("profile-emoji-picker"),emojiToggle=element("profile-emoji-toggle");
  let emojiBuilt=false,emojiLoading=false;
  async function buildEmojiPicker(){
    if(emojiBuilt||emojiLoading)return;
    emojiLoading=true;
    try{
      const {emojiGroups,searchEmoji,EMOJI_PAGE_SIZE}=await import("./profile-emoji");
      const controls=document.createElement("div");controls.className="profile-emoji-controls";
      const search=document.createElement("input");search.type="search";search.placeholder="Search emoji";search.setAttribute("aria-label","Search emoji");
      const groups=document.createElement("select");groups.setAttribute("aria-label","Emoji category");
      for(const [value,label] of [["","All emoji"],...emojiGroups.map(v=>[v,v])]){const option=document.createElement("option");option.value=value;option.textContent=label;groups.append(option);}
      const grid=document.createElement("div");grid.className="profile-emoji-grid";
      const pagination=document.createElement("div");pagination.className="profile-emoji-pagination";
      const previous=document.createElement("button"),next=document.createElement("button"),status=document.createElement("span");
      previous.type=next.type="button";previous.textContent="‹";next.textContent="›";previous.setAttribute("aria-label","Previous emoji page");next.setAttribute("aria-label","Next emoji page");status.setAttribute("aria-live","polite");
      let page=0;
      const render=()=>{
        const items=searchEmoji(search.value,groups.value),pages=Math.max(1,Math.ceil(items.length/EMOJI_PAGE_SIZE));page=Math.max(0,Math.min(page,pages-1));
        grid.replaceChildren();
        for(const {emoji,name} of items.slice(page*EMOJI_PAGE_SIZE,(page+1)*EMOJI_PAGE_SIZE)){
          const button=document.createElement("button");button.type="button";button.textContent=emoji;button.title=name;button.setAttribute("aria-label","Insert "+name);
          button.addEventListener("click",()=>{
            if(!editing)return;
            const inserted=insertBioEmoji(bio.value,emoji,bio.selectionStart??bio.value.length,bio.selectionEnd??bio.value.length);
            if(!inserted){report(`About me must be at most ${BIO_LIMIT} characters.`);return;}
            bio.value=inserted.value;bio.focus?.();bio.setSelectionRange?.(inserted.caret,inserted.caret);updateBioCount();report("");
          });grid.append(button);
        }
        previous.disabled=page===0;next.disabled=page===pages-1;status.textContent=items.length?`${page+1} / ${pages} · ${items.length} emoji`:"No matching emoji";
      };
      search.addEventListener("input",()=>{page=0;render();});groups.addEventListener("change",()=>{page=0;render();});
      previous.addEventListener("click",()=>{page--;render();});next.addEventListener("click",()=>{page++;render();});
      controls.append(search,groups);pagination.append(previous,status,next);emojiPicker.replaceChildren(controls,grid,pagination);emojiBuilt=true;render();
    }catch{emojiPicker.textContent="Emoji picker could not load. You can still use your device emoji keyboard.";}finally{emojiLoading=false;}
  }
  emojiToggle.addEventListener("click",()=>{
    if(!editing)return;
    emojiPicker.hidden=!emojiPicker.hidden;
    emojiToggle.setAttribute("aria-expanded",String(!emojiPicker.hidden));
    if(!emojiPicker.hidden)void buildEmojiPicker();
  });
  element("profile-language-add").addEventListener("click", () => {
    if (!editing) return;
    draftLanguages = normalizeLanguages([...draftLanguages, language.value]);
    renderLanguages();
  });
  element("profile-save").addEventListener("click", () => {
    if (!editing || !options.isActive()) return;
    const issue = usernameError(name.value);
    if (issue) {
      name.setAttribute("aria-invalid", "true");
      report(issue);
      name.focus?.();
      return;
    }
    if (!bioValid(bio.value)) {
      report(`About me must be at most ${BIO_LIMIT} characters.`);
      bio.focus?.();
      return;
    }
    const next = validateProfile({...profile, name: name.value.trim(), bio: bio.value,
      languages: draftLanguages, presence: presence.value});
    if (!persist(next)) { report("Could not save profile. Check browser storage."); return; }
    setEditing(false);
    renderAvatar();
    report("");
    edit.focus?.();
  });
  for (const [id, heading, description] of details) {
    const button = element<HTMLButtonElement>("profile-" + id);
    button.addEventListener("click", () => {
      if (!openDetail(button, id, heading, description)) return;
      if (id === "stats" || id === "game-day") element("profile-detail-" + id).hidden = false;
      else if (id === "status-card") {element("profile-gallery-feedback").textContent="";renderGallery();if(!galleryLoading)void refreshGallery();}
      else if (id === "mail") renderMail();
      else renderCollection();
    });
  }
  element("profile-manage-social").addEventListener("click",()=>{managingSocial=!managingSocial;renderProfile();});
  for (const platform of SOCIAL_PLATFORMS) {
    const button = element<HTMLButtonElement>("profile-" + platform.toLowerCase());
    button.addEventListener("click", () => {
      if (!openDetail(button, "social", platform, "Add a profile link. This does not connect or verify your account.")) return;
      activePlatform = platform;
      element("profile-detail-social").hidden = false;
      renderSocial();
    });
  }
  for (const filter of ["all", "earned", "locked"]) element("profile-collection-" + filter).addEventListener("click", () => renderCollection(filter));
  for (const filter of ["all", "screenshot", "video", "published"] as const) element("profile-gallery-" + filter).addEventListener("click", () => renderGallery(filter));
  for (const tab of ["inbox", "sent"] as const) element("profile-mail-" + tab).addEventListener("click", () => renderMail(tab));
  element("profile-social-save").addEventListener("click", () => saveSocial());
  element("profile-social-remove").addEventListener("click", () => saveSocial(true));
  async function shareCapture(remove=false){
    const item=previewCapture,action=options.mediaAction;
    if(!item||!action||mutationBusy)return;
    const feedback=element("profile-capture-feedback");
    if(!remove&&!confirm("Share this capture publicly on your Blockxy profile?"))return;
    mutationBusy=true;
    try{
      if(remove)await action("profile-media-remove",{id:item.id});
      else{
        if(item.blob.size>2097152)throw Error("Public captures must be at most 2 MiB.");
        const bytes=new Uint8Array(await item.blob.arrayBuffer());
        let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        await action("profile-media-publish",{id:item.id,kind:item.kind,purpose:item.purpose??"gallery",mime:item.blob.type.split(";")[0],data:btoa(binary)});
      }
      if(previewCapture===item)feedback.textContent=remove?"Public copy removed.":"Shared on your public profile.";
    }catch(e){if(previewCapture===item)feedback.textContent=e instanceof Error?e.message:"Could not share capture.";}
    finally{mutationBusy=false;}
  }
  element("profile-capture-share").addEventListener("click",()=>void shareCapture());
  element("profile-capture-unshare").addEventListener("click",()=>void shareCapture(true));
  element("profile-capture-publish").addEventListener("click",()=>void mutateCapture());
  element("profile-capture-delete").addEventListener("click",()=>void mutateCapture(true));
  element("profile-capture-close").addEventListener("click", () => {
    const opener = captureOpener;
    closePreview();
    opener?.focus?.();
  });
  element("profile-back").addEventListener("click", () => {
    if(activeDetail==="social"){managingSocial=false;renderProfile();}
    showOverview();
    report("");
    if(detailOpener?.hidden)element("profile-manage-social").focus?.();else detailOpener?.focus?.();
    detailOpener = undefined;
  });

  return {
    open() {
      managingSocial=false;
      if (options.storage) profile = readProfile(options.storage);
      showOverview();
      setEditing(false);
      renderAvatar();
      renderGameDay();
      renderActivity();
      void refreshProfilePosts();
      galleryItems=[];galleryError="";galleryLoading=false;renderStatusSummary();
      void refreshGallery();
      applyAboutArt(undefined,localAbout==="plain"?"plain":"");
      if(options.getArt)void options.getArt().then(art=>{if(options.isActive()){const selected=art.items.find(item=>item.id===art.selected);applyArt(selected?.image,selected?.name);if(localAbout!=="plain"&&localAbout!=="")applyAboutArt(art.items.find(item=>item.id===art.aboutSelected)?.image,art.aboutSelected);}}).catch(()=>undefined);
      report("");
    },
    close() {
      setEditing(false);
      galleryGeneration++;postsTicket++;galleryLoading=false;releaseStatusPreview();
      detailOpener = undefined;
      showOverview();
    },
  };
}
