import {MAX_GALLERY_BYTES,MAX_GALLERY_COUNT,type CaptureLibrary} from "./profile-captures";
import {readFirstPlay,nextGameDay} from "./profile-game-day";
import {emptyProfile, readProfile, validateProfile, writeProfile, type LocalProfile} from "./menu-data";
import {
  BIO_LIMIT, PRESENCE_NAMES, SOCIAL_PLATFORMS, filterCaptures, normalizeLanguages, normalizeSocialLink,
  usernameError, type CaptureFilter, type ProfileCapture, type ProfileLanguage, type SocialPlatform,
} from "./profile-model";

type ProfilePanelOptions = {
  storage?: Pick<Storage, "getItem" | "setItem">;
  isActive: () => boolean;
  /** Optional read-only capture provider. The game uses its persistent camera library. */
  getCaptures?: () => readonly ProfileCapture[];
  captureLibrary?: CaptureLibrary;
};

type DetailId = "achievements" | "trophies" | "medals" | "stats" | "status-card" | "mail" | "game-day";
const details: ReadonlyArray<readonly [DetailId, string, string]> = [
  ["achievements", "Achievements", "Track your gameplay milestones here."],
  ["trophies", "Trophies", "Your earned trophies will appear here."],
  ["medals", "Medals", "Your earned medals will appear here."],
  ["stats", "Stats", "Gameplay stats will be available when game modes are connected."],
  ["status-card", "Status", "Only captures from the in-game camera can appear here."],
  ["mail", "Blockxymail", "Your internal mailbox will be available when the mail service is connected."],
  ["game-day", "Game Day", "Your yearly celebration begins on the anniversary of your first play."],
];
const detailPanels = ["stats", "collection", "gallery", "mail", "game-day", "social"] as const;

export function mountProfilePanel(options: ProfilePanelOptions) {
  const element = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>("#" + id)!;
  const name = element<HTMLInputElement>("profile-name"), bio = element<HTMLTextAreaElement>("profile-bio");
  const language = element<HTMLSelectElement>("profile-language"), presence = element<HTMLSelectElement>("profile-presence");
  const status = element("profile-status"), edit = element<HTMLButtonElement>("profile-edit");
  const overview = element("profile-overview"), detail = element("profile-detail-view");
  const avatar = element<HTMLImageElement>("avatar-image");
  const socialInput = element<HTMLInputElement>("profile-social-url");
  const socialVisit = element<HTMLAnchorElement>("profile-social-visit");
  const captureImage = element<HTMLImageElement>("profile-capture-image");
  const captureVideo = element<HTMLVideoElement>("profile-capture-video");
  let profile = options.storage ? readProfile(options.storage) : {...emptyProfile};
  let editing = false;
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

  function renderAvatar() {
    avatar.hidden = !profile.avatar;
    if (profile.avatar) avatar.src = profile.avatar;
    else avatar.removeAttribute("src");
  }
  avatar.addEventListener("error", () => { avatar.hidden = true; });
  renderAvatar();

  function report(message: string) { status.textContent = message; }
  function updateBioCount() { element("profile-bio-count").textContent = `${Array.from(bio.value).length} / ${BIO_LIMIT}`; }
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
    element("profile-bio-display").textContent = profile.bio || "No bio yet.";
    element("profile-language-display").textContent = profile.languages?.join(", ") || "None selected";
    element("profile-presence-wrap").hidden = !profile.presence;
    element("profile-presence-display").textContent = profile.presence ? PRESENCE_NAMES[profile.presence] + " (local)" : "";
    name.value = profile.name;
    bio.value = profile.bio ?? "";
    presence.value = profile.presence ?? "";
    draftLanguages = [...(profile.languages ?? [])];
    renderLanguages();
    updateBioCount();
    name.removeAttribute("aria-invalid");
    for (const platform of SOCIAL_PLATFORMS) {
      const button = element("profile-" + platform.toLowerCase());
      const linked = !!profile.socialLinks?.[platform];
      button.setAttribute("data-linked", String(linked));
      button.setAttribute("aria-label", platform + (linked ? " — saved link" : " — not linked"));
    }
  }

  function setEditing(value: boolean) {
    editing = value;
    for (const id of ["profile-name-editor", "profile-bio-editor", "profile-language-editor", "profile-edit-actions"])
      element(id).hidden = !value;
    edit.hidden = value;
    element("profile-bio-display").hidden = value;
    element("profile-language-display").hidden = value;
    if (!value) renderProfile();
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
    closePreview();
    activeDetail = activePlatform = undefined;
    overview.hidden = false;
    detail.hidden = true;
    for (const panel of detailPanels) element("profile-detail-" + panel).hidden = true;
  }
  function openDetail(button: HTMLButtonElement, id: DetailId | "social", heading: string, description: string) {
    if (!options.isActive()) return false;
    if (editing) { report("Save or cancel your edits first."); return false; }
    report("");
    closePreview();
    detailOpener = button;
    activeDetail = id;
    activePlatform = undefined;
    overview.hidden = true;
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
    const published=galleryItems.filter(item=>item.published);
    const count = published.length;
    if(count&&!galleryLoading&&!galleryError){
      const latest=published[0];
      statusUrl=URL.createObjectURL(latest.blob);
      const media=latest.kind==="video"?element<HTMLVideoElement>("profile-status-video"):element<HTMLImageElement>("profile-status-thumb");
      media.src=statusUrl;media.hidden=false;
    }
    element("profile-status-summary").textContent = galleryLoading ? "Checking camera gallery…" : galleryError ? "Camera gallery unavailable" :
      count ? `${count} local status${count===1?"":"es"}` : galleryItems.length ? `${galleryItems.length} camera capture${galleryItems.length===1?"":"s"}` : "No camera captures yet";
  }
  async function refreshGallery() {
    if(!options.captureLibrary)return;
    const generation=++galleryGeneration;
    galleryLoading=true;galleryError="";renderStatusSummary();
    if(activeDetail==="status-card")renderGallery(galleryFilter);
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
    if(activeDetail==="status-card")renderGallery(galleryFilter);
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
    publish.hidden=remove.hidden=!options.captureLibrary;
    publish.disabled=remove.disabled=mutationBusy;
    publish.textContent=capture.published?"Unpublish local status":"Publish local status";
    remove.textContent="Delete capture";
    element("profile-capture-feedback").textContent=capture.published?"Published on this browser only.":"";
    element("profile-capture-close").focus?.();
  }
  function renderGallery(filter: CaptureFilter = "all") {
    if (activeDetail !== "status-card") return;
    galleryFilter=filter;
    closePreview();
    element("profile-detail-gallery").hidden = false;
    setPressed("profile-gallery-", ["all", "screenshot", "video", "published"], filter);
    const list = element("profile-gallery-list");
    list.replaceChildren();
    const all=options.captureLibrary ? galleryItems : options.getCaptures?.() ?? [];
    const captures = filterCaptures(all, filter);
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
      button.addEventListener("click", () => { if (activeDetail === "status-card" && options.isActive()) showCapture(capture, button); });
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
  bio.addEventListener("input", updateBioCount);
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
    if (Array.from(bio.value).length > BIO_LIMIT) {
      report(`About me must be at most ${BIO_LIMIT} characters.`);
      bio.focus?.();
      return;
    }
    const next = validateProfile({...profile, name: name.value.trim(), bio: bio.value,
      languages: draftLanguages, presence: presence.value});
    if (!persist(next)) { report("Could not save profile. Check browser storage."); return; }
    setEditing(false);
    renderAvatar();
    report("Profile saved.");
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
  element("profile-capture-publish").addEventListener("click",()=>void mutateCapture());
  element("profile-capture-delete").addEventListener("click",()=>void mutateCapture(true));
  element("profile-capture-close").addEventListener("click", () => {
    const opener = captureOpener;
    closePreview();
    opener?.focus?.();
  });
  element("profile-back").addEventListener("click", () => {
    showOverview();
    report("");
    detailOpener?.focus?.();
    detailOpener = undefined;
  });

  return {
    open() {
      if (options.storage) profile = readProfile(options.storage);
      showOverview();
      setEditing(false);
      renderAvatar();
      renderGameDay();
      galleryItems=[];galleryError="";galleryLoading=false;renderStatusSummary();
      void refreshGallery();
      report("");
    },
    close() {
      editing = false;
      galleryGeneration++;galleryLoading=false;releaseStatusPreview();
      detailOpener = undefined;
      showOverview();
    },
  };
}
