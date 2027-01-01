import {mountClans} from "./clan-panel";
import {mountTickets} from "./tickets";
import {setMenuRevealOrigin,closeMenuPage,closeMenuImmediately,isMenuClosing} from "./menu-transition";
import {mountCommunity} from "./community-panel";
import {mountShop} from "./shop";
import "./menu-refresh.css";
import "./menu.css";
import "./profile.css";
import "./menu-polish.css";
import "./profile-layout.css";
import {mountActivities,activityTitles,type Activity} from "./menu-activities";
import {mountEventCarousel} from "./menu-events";
import {mountSocialPanel} from "./social-panel";
import {MenuState,type MenuSection} from "./menu-state";
import {type SavedWorldList} from "./menu-data";
import {mountProfilePanel} from "./profile-panel";
import {type CaptureLibrary} from "./profile-captures";
import {type ProfileCapture} from "./profile-model";

type MenuOptions = {
  openSettings: (page?:boolean) => void;
  closeSettings?:()=>void;
  online?: boolean;
  profileStorage?: Pick<Storage, "getItem" | "setItem">;
  savedWorlds?: () => Promise<SavedWorldList>;
  getProfileCaptures?: () => readonly ProfileCapture[];
  captureLibrary?: CaptureLibrary;
};

export const GAME_SLOT_COUNT = 18;

export function menuSlots() {
  return Array.from({ length: GAME_SLOT_COUNT }, (_, id) => ({ id, available: false, label: `Unassigned game slot ${id + 1}` }));
}

export function mountMenu(options: MenuOptions) {
  const element = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const dialog = element<HTMLDialogElement>("#menu-dialog");
  const title = element("#dialog-title"), message = element("#dialog-message");
  const menuStatus = element("#menu-status");
  const profilePanel = element("#profile-options"), friendsPanel = element("#friends-options");
  const profileCount = element("#profile-world-count");
  const state = new MenuState();
  const activities=mountActivities(element("#activity-options"));
  const shop=mountShop(element("#shop-options"));
  mountEventCarousel();
  const social = mountSocialPanel(options.profileStorage,uid=>openPublic(uid));
  const community=mountCommunity(social.api);
  const tickets=mountTickets(element("#ticket-options"),options.profileStorage,social.api);
  const clans=mountClans(element("#clans-options"),social.api,()=>element("#friends-button").click());
  let routing=false;
  const route=(name:string)=>{if(typeof window!=="undefined"&&!routing&&window.location.hash!=="#/"+name)window.history.pushState(null,"","#/"+name);};
  const profile = mountProfilePanel({storage: options.profileStorage,
    isActive: () => state.screen === "profile" && dialog.open, getCaptures: options.getProfileCaptures, captureLibrary:options.captureLibrary, mediaAction:social.api, getVisitors:social.getVisitors,getPosts:social.getProfilePosts, getShareUrl:social.getShareUrl,getArt:()=>social.api("profile-backgrounds"),selectArt:id=>social.api("profile-background-select",{id}),selectAboutArt:id=>social.api("profile-about-background-select",{id})});
  let opener:HTMLElement|undefined;

  function showMenuStatus(description: string) { menuStatus.textContent = description; menuStatus.hidden = !description; }
  function open(name: string, description: string, section: MenuSection = "message",pageName:string=section) {
    if (isMenuClosing(dialog)) return false;
    if (!dialog.open && typeof document.querySelectorAll === "function" && document.querySelectorAll("dialog[open]").length) return false;
    if (!state.open(section)) return false;
    if (section !== "profile") profile.close();
    if(section!=="activity")activities.close();
    if(!dialog.open)opener=document.activeElement as HTMLElement|undefined;
    dialog.setAttribute("data-section", section);
    if(section!=="play"){dialog.setAttribute("data-page","");route(pageName);}else dialog.removeAttribute("data-page");
    community.close();clans.close();tickets.close();
    title.textContent = name; message.textContent = description;
    showMenuStatus("");
    profilePanel.hidden = section !== "profile";
    friendsPanel.hidden = section !== "friends";
    element("#ticket-options").hidden = section !== "ticket";
    element("#clans-options").hidden = section !== "clans";
    element("#mail-options").hidden = section !== "mail";
    element("#notifications-options").hidden = section !== "notifications";
    element("#activity-options").hidden = section !== "activity";
    element("#shop-options").hidden = section !== "shop";
    for(const name of ["public-profile","community","extensions","leaderboard"])element("#"+name+"-options").hidden=section!==name;
    if (section !== "friends" && section !== "mail" && section !== "notifications") social.close();
    if (!dialog.open) {setMenuRevealOrigin(dialog);dialog.showModal();}
    return true;
  }
  async function refreshWorlds() {
    const token=state.ticket();
    profileCount.textContent="Checking saved worlds…";
    let result: SavedWorldList;
    try { result=await (options.savedWorlds?.() ?? Promise.resolve({entries: [], partial: true})); }
    catch { result={entries: [], partial: true}; }
    if (!state.isCurrent(token,"profile") || !dialog.open) return;
    profileCount.textContent=result.partial
      ? `Saved world entries available: ${result.entries.length} (storage partly unavailable)`
      : `Saved world entries: ${result.entries.length}`;
  }

  const grid = element("#game-grid");
  grid.replaceChildren();
  for (const slot of menuSlots()) {
    const tile=document.createElement("button");
    tile.type="button";tile.className="game-tile unassigned";tile.disabled=true;
    tile.setAttribute("aria-label",slot.label);tile.textContent="?";grid.append(tile);
  }

  element("#profile-button").addEventListener("click", () => {
    if(!open("Profile", "Your profile is stored on this browser only.", "profile"))return;
    opener=element("#profile-button");
    profile.open();
    void refreshWorlds();
  });
  element("#friends-button").addEventListener("click", () => {if(open("Friends", "Friend requests and live status are unavailable until you connect the local service.", "friends")){opener=element("#friends-button");social.open("friends");}});
  const openMail=()=>{if(open("Blockxymail","Internal player mail.","mail"))social.open("mail");};
  element("#ticket-button").addEventListener("click",()=>{if(open("Tickets","","ticket")){opener=element("#ticket-button");tickets.open();}});
  element("#mail-button").addEventListener("click",openMail);
  element("#clans-button").addEventListener("click",()=>{if(open("Clans","","clans")){opener=element("#clans-button");clans.open();}});
  element("#profile-open-mail").addEventListener("click",openMail);
  element("#notifications-button").addEventListener("click",()=>{if(open("Notifications","Official updates and personal game notices.","notifications"))social.open("notifications");});
  element("#settings-button").addEventListener("click", () => { if(state.screen!=="home"||dialog.open)return;showMenuStatus(""); route("settings");options.openSettings(true); });
  element("#shop-button").addEventListener("click", () => {if(open("Shop", "", "shop")){opener=element("#shop-button");shop.open();}});
  element("#pet-button").addEventListener("click", () => {if(open("Pet", "Pet features are not available yet.","message","pet"))opener=element("#pet-button");});
  element("#reward-ad-button").addEventListener("click", () => {if(open("Watch Ad", "Rewarded ads are not available yet. No coins have been awarded.","message","reward-ad"))opener=element("#reward-ad-button");});
  for(const activity of Object.keys(activityTitles) as Activity[])element("#"+activity+"-button").addEventListener("click",()=>{if(open(activityTitles[activity],"","activity",activity)){opener=element("#"+activity+"-button");activities.open(activity);}});
  element("#dialog-close").addEventListener("click", () => closeMenuPage(dialog));
  dialog.addEventListener("cancel",event=>{event.preventDefault();closeMenuPage(dialog);});
  function openPublic(uid:string){
    if(uid==="chatgpt-preview"){
      if(open("Player profile","","public-profile","chatgpt-preview"))void community.open("public-profile",element("#public-profile-options"),uid);
      return;
    }
    if(!/^[A-Za-z0-9!_~-]{15}$/.test(uid))return;
    if(open("Player profile","","public-profile","profile/"+encodeURIComponent(uid)))void community.open("public-profile",element("#public-profile-options"),uid);
  }
  for(const [name,label] of [["community","Blockxy social"],["extensions","Extensions"],["leaderboard","Leaderboard"]] as const){
    element("#"+name+"-button").addEventListener("click",()=>{if(open(label,"",name))void community.open(name,element("#"+name+"-options"));});
  }
  if(typeof window!=="undefined"){
    const dispatch=()=>{
      routing=true;
      try{
        const path=window.location.hash.replace(/^#\//,"");
        if(path!=="settings")options.closeSettings?.();
        if(path==="settings"&&dialog.open){closeMenuImmediately(dialog);state.close();}
        if(isMenuClosing(dialog)){closeMenuImmediately(dialog);state.close();}
        if(path==="chatgpt-preview"){openPublic("chatgpt-preview");return;}
        if(path.startsWith("profile/")){try{openPublic(decodeURIComponent(path.slice(8)));}catch{/* invalid link */}return;}
        const valid=["profile","friends","mail","ticket","notifications","settings","shop","pet","reward-ad","clans","community","extensions","leaderboard",...Object.keys(activityTitles)];
        if(valid.includes(path)){element("#"+path+"-button").click();return;}
        if(dialog.open)closeMenuImmediately(dialog);
      }finally{routing=false;}
    };
    window.addEventListener("popstate",dispatch);
    const shared=new URLSearchParams(window.location.search).get("player");
    if(shared&&!window.location.hash)openPublic(shared);else if(window.location.hash)dispatch();
  }
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if(typeof window!=="undefined"&&window.location.hash.startsWith("#/")&&window.location.hash!=="#/settings"&&!routing)window.history.replaceState(null,"",window.location.pathname+window.location.search);
    community.close();clans.close();tickets.close();state.close(); activities.close(); social.close(); profile.close();
    if(state.screen==="home"&&opener?.isConnected&&opener.getClientRects().length)opener.focus({preventScroll:true});
    opener=undefined;
  });

  return {
    syncFriendPreference: social.syncFriendPreference,
    canLaunch() { return false; },
    profileSceneVisible() {return state.screen==="profile"&&dialog.open&&!element("#profile-overview").hidden;},
    sceneVisible() { return true; },
    entryError(description: string) { state.failed();showMenuStatus(description); },
  };
}
