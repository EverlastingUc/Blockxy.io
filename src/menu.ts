import {setMenuRevealOrigin,closeMenuPage,closeMenuImmediately,isMenuClosing} from "./menu-transition";
import {mountCommunity} from "./community-panel";
import {mountShop} from "./shop";
import {recordPlay} from "./profile-activity";
import "./menu-refresh.css";
import "./menu.css";
import "./profile.css";
import "./menu-polish.css";
import "./profile-layout.css";
import {mountActivities,activityTitles,type Activity} from "./menu-activities";
import {mountEventCarousel} from "./menu-events";
import {mountSocialPanel} from "./social-panel";
import {MenuState,readMenuMemory,saveMenuMemory,type MenuSection} from "./menu-state";
import {type SavedWorldList} from "./menu-data";
import {mountProfilePanel} from "./profile-panel";
import {type CaptureLibrary} from "./profile-captures";
import {recordFirstPlay} from "./profile-game-day";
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

export function menuSlots(online = false) {
  return Array.from({ length: GAME_SLOT_COUNT }, (_, index) => index === 0
    ? { id: index, available: true, label: online ? "Local room" : "Voxel world" }
    : { id: index, available: false, label: `Unassigned game slot ${index + 1}` });
}

export function mountMenu(options: MenuOptions) {
  const element = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const dialog = element<HTMLDialogElement>("#menu-dialog");
  const title = element("#dialog-title"), message = element("#dialog-message");
  const play = element("#play-options"), profilePanel = element("#profile-options"), friendsPanel = element("#friends-options");
  const error = element("#world-setup-error"), menuStatus = element("#menu-status");
  const seedControls = element(".seed-controls"), savedControls = element("#saved-worlds");
  const seed = element<HTMLInputElement>("#world-seed");
  const savedSelect = element<HTMLSelectElement>("#saved-world-select"), savedStatus = element("#saved-world-status");
  const playButton = element<HTMLButtonElement>("#play-button");
  const profileCount = element("#profile-world-count");
  let selected: HTMLButtonElement | undefined;
  const state = new MenuState();
  const activities=mountActivities(element("#activity-options"));
  const shop=mountShop(element("#shop-options"));
  mountEventCarousel();
  const social = mountSocialPanel(options.profileStorage,uid=>openPublic(uid));
  const community=mountCommunity(social.api);
  let routing=false;
  const route=(name:string)=>{if(typeof window!=="undefined"&&!routing&&window.location.hash!=="#/"+name)window.history.pushState(null,"","#/"+name);};
  const profile = mountProfilePanel({storage: options.profileStorage,
    isActive: () => state.screen === "profile" && dialog.open, getCaptures: options.getProfileCaptures, captureLibrary:options.captureLibrary, getVisitors:social.getVisitors,getPosts:social.getProfilePosts, getShareUrl:social.getShareUrl,getArt:()=>social.api("profile-backgrounds"),selectArt:id=>social.api("profile-background-select",{id}),selectAboutArt:id=>social.api("profile-about-background-select",{id})});
  let memory = options.profileStorage ? readMenuMemory(options.profileStorage) : {lastCard:null,lastWorld:""};
  let opener:HTMLElement|undefined;
  function persistMemory(){if(options.profileStorage)saveMenuMemory(options.profileStorage,memory);}

  function clearError() { error.textContent = ""; error.hidden = true; }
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
    community.close();
    if (section !== "play") { selected?.classList.remove("selected"); selected = undefined; }
    title.textContent = name; message.textContent = description;
    clearError(); showMenuStatus("");
    play.hidden = section !== "play";
    profilePanel.hidden = section !== "profile";
    friendsPanel.hidden = section !== "friends";
    element("#mail-options").hidden = section !== "mail";
    element("#notifications-options").hidden = section !== "notifications";
    element("#activity-options").hidden = section !== "activity";
    element("#shop-options").hidden = section !== "shop";
    for(const name of ["public-profile","community","extensions","leaderboard"])element("#"+name+"-options").hidden=section!==name;
    if (section !== "friends" && section !== "mail" && section !== "notifications") social.close();
    if (!dialog.open) {setMenuRevealOrigin(dialog);dialog.showModal();}
    return true;
  }
  function syncSavedSeed() {
    // The select reflects the seed input, including manually typed new seeds.
    savedSelect.value = Array.from(savedSelect.options).some(o => o.value === seed.value) ? seed.value : "";
  }
  function setSavedResults(list: SavedWorldList) {
    const placeholder = document.createElement("option");
    placeholder.value = ""; placeholder.textContent = "Choose a saved world";
    savedSelect.replaceChildren(placeholder);
    for (const entry of list.entries) {
      const item = document.createElement("option");
      item.value = entry.seed; item.textContent = entry.seed+(entry.seed===memory.lastWorld?" (last opened)":"");
      savedSelect.append(item);
    }
    savedSelect.disabled = list.entries.length === 0;
    syncSavedSeed();
    savedStatus.textContent = list.partial
      ? "Some browser storage is unavailable. Available entries are shown."
      : list.entries.length ? "" : "No saved worlds yet.";
  }
  async function refreshWorlds(section: "play" | "profile") {
    const token = state.ticket();
    if (section === "play") {
      savedSelect.disabled = true; savedStatus.textContent = "Finding saved worlds…";
      savedSelect.replaceChildren();
    } else profileCount.textContent = "Checking saved worlds…";
    let result: SavedWorldList;
    try { result = await (options.savedWorlds?.() ?? Promise.resolve({entries: [], partial: true})); }
    catch { result = {entries: [], partial: true}; }
    if (!state.isCurrent(token,section) || !dialog.open) return;
    if (section === "play") setSavedResults(result);
    else profileCount.textContent = result.partial
      ? `Saved world entries available: ${result.entries.length} (storage partly unavailable)`
      : `Saved world entries: ${result.entries.length}`;
  }

  const grid = element("#game-grid");
  grid.replaceChildren();
  for (const slot of menuSlots(options.online)) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "game-tile";
    tile.disabled = !slot.available;
    tile.setAttribute("aria-label", slot.label);
    if (slot.available) {
      tile.classList.add("available");
      if(memory.lastCard===0)tile.classList.add("last-selected");
      const decoration = document.createElement("span");
      decoration.className = "tile-landscape";
      decoration.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "tile-name"; name.textContent = slot.label;
      const action = document.createElement("span");
      action.className = "tile-action"; action.textContent = "Play →";
      tile.append(decoration, name, action);
      tile.addEventListener("click", () => {
        if(!open(options.online ? "Local room" : "World setup",
          options.online ? "Join the existing local multiplayer room." : "Build or explore a voxel world. Choose a seed or a saved world.", "play"))return;
        opener=tile; selected = tile; tile.classList.add("selected");tile.classList.add("last-selected");
        memory={...memory,lastCard:0};persistMemory();
        if (!options.online) void refreshWorlds("play");
      });
    } else {
      tile.classList.add("unassigned");
      tile.textContent = "?";
    }
    grid.append(tile);
  }

  seedControls.hidden = savedControls.hidden = !!options.online;
  if (options.online) playButton.textContent = "Join room →";
  element("#profile-button").addEventListener("click", () => {
    if(!open("Profile", "Your profile is stored on this browser only.", "profile"))return;
    opener=element("#profile-button");
    profile.open();
    void refreshWorlds("profile");
  });
  element("#friends-button").addEventListener("click", () => {if(open("Friends", "Friend requests and live status are unavailable until you connect the local service.", "friends")){opener=element("#friends-button");social.open("friends");}});
  const openMail=()=>{if(open("Blockxymail","Internal player mail.","mail"))social.open("mail");};
  element("#mail-button").addEventListener("click",openMail);
  element("#clans-button").addEventListener("click",()=>{if(open("Clans","Clan features are not available yet.","message","clans"))opener=element("#clans-button");});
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
        if(path.startsWith("profile/")){try{openPublic(decodeURIComponent(path.slice(8)));}catch{/* invalid link */}return;}
        const valid=["profile","friends","mail","notifications","settings","shop","pet","reward-ad","clans","community","extensions","leaderboard",...Object.keys(activityTitles)];
        if(valid.includes(path)){element("#"+path+"-button").click();return;}
        if(dialog.open)closeMenuImmediately(dialog);
      }finally{routing=false;}
    };
    window.addEventListener("popstate",dispatch);
    const shared=new URLSearchParams(window.location.search).get("player");
    if(shared&&!window.location.hash)openPublic(shared);else if(window.location.hash)dispatch();
  }
  seed.addEventListener("input", () => { clearError(); syncSavedSeed(); });
  seed.addEventListener("keydown", event => { if (event.key === "Enter" && !playButton.disabled) { event.preventDefault(); playButton.click(); } });
  element("#random-seed").addEventListener("click", () => { clearError(); syncSavedSeed(); });
  savedSelect.addEventListener("change", () => {
    if (savedSelect.value) seed.value = savedSelect.value;
    clearError(); syncSavedSeed();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if(typeof window!=="undefined"&&window.location.hash.startsWith("#/")&&window.location.hash!=="#/settings"&&!routing)window.history.replaceState(null,"",window.location.pathname+window.location.search);
    community.close();state.close(); activities.close(); social.close(); profile.close(); selected?.classList.remove("selected"); selected = undefined; clearError();
    if(state.screen==="home"&&opener?.isConnected&&opener.getClientRects().length)opener.focus({preventScroll:true});
    opener=undefined;
  });

  return {
    syncFriendPreference: social.syncFriendPreference,
    closeWorldSetup() { if(!state.launch())return; if (dialog.open) closeMenuImmediately(dialog); showMenuStatus("Opening world…"); },
    canLaunch() { return state.screen==="play"; },
    profileSceneVisible() {return state.screen==="profile"&&dialog.open&&!element("#profile-overview").hidden;},
    sceneVisible() { return state.screen!=="launching"&&state.screen!=="playing"; },
    enteredWorld(seed?:string) {if(state.screen==="launching"&&options.profileStorage){recordFirstPlay(options.profileStorage);recordPlay(options.profileStorage,new Date(),options.online?"Local room":"Voxel world");}state.entered();if(seed){memory={lastCard:0,lastWorld:seed};persistMemory();}showMenuStatus("");},
    entryError(description: string) { state.failed();showMenuStatus(description); },
    worldSetupError(description: string) { error.textContent = description; error.hidden = false; },
  };
}
