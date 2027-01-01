import {afterEach, describe, expect, it, vi} from "vitest";
import {GAME_SLOT_COUNT, menuSlots, mountMenu} from "./menu";
import {PROFILE_KEY, type SavedWorldList} from "./menu-data";
import {type ProfileCapture} from "./profile-model";
import {type CaptureLibrary} from "./profile-captures";
import {FIRST_PLAY_KEY} from "./profile-game-day";

// Minimal DOM contract double tests event wiring without a browser or GPU.
class MenuElement {
  type = "";
  value = "";
  get options() { return this.children; }
  className = "";
  textContent = "";
  disabled = false;
  hidden = false;
  open = false;
  children: MenuElement[] = [];
  attributes = new Map<string, string>();
  classes = new Set<string>();
  classList = {add: (value: string) => this.classes.add(value), remove: (value: string) => this.classes.delete(value)};
  listeners = new Map<string, (() => void)[]>();
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  append(...children: MenuElement[]) { this.children.push(...children); }
  replaceChildren(...children: MenuElement[]) { this.children = [...children]; }
  addEventListener(name: string, listener: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }
  dispatch(name: string) { for (const listener of this.listeners.get(name) ?? []) listener(); }
  click() { if (!this.disabled) this.dispatch("click"); }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch("close"); }
}

function harness(online = false, savedWorlds: () => Promise<SavedWorldList> = async () => ({entries: [{seed:"alpha",local:true,checkpoint:false}],partial:false}), captures: readonly ProfileCapture[] = [], storage = new Map<string,string>(), captureLibrary?:CaptureLibrary) {
  const elements = new Map<string, MenuElement>();
  const get = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, new MenuElement());
    return elements.get(selector)!;
  };
  vi.stubGlobal("document", {querySelector: get, createElement: () => new MenuElement()});
  const openSettings = vi.fn();
  const profileStorage = {getItem: (key:string) => storage.get(key)??null, setItem: (key:string,value:string) => {storage.set(key,value);}};
  const menu = mountMenu({openSettings, online, savedWorlds, profileStorage, getProfileCaptures: () => captures,captureLibrary});
  return {get, menu, openSettings, storage, tiles: get("#game-grid").children};
}

afterEach(() => vi.unstubAllGlobals());

describe("main menu foundation", () => {
  it("exposes exactly one playable slot and seventeen placeholders", () => {
    const slots = menuSlots();
    expect(slots).toHaveLength(GAME_SLOT_COUNT);
    expect(slots.filter(slot => slot.available)).toEqual([{id: 0, available: true, label: "Voxel world"}]);
    expect(new Set(slots.map(slot => slot.id)).size).toBe(18);
    const {tiles, get} = harness();
    expect(tiles.filter(tile => !tile.disabled)).toHaveLength(1);
    expect(tiles.slice(1).every(tile => tile.disabled && tile.textContent === "?")).toBe(true);
    tiles[1].click();
    expect(get("#menu-dialog").open).toBe(false);
  });
  it("opens existing world setup, retains selection and shows errors until cleared", () => {
    const {tiles, get, menu} = harness();
    tiles[0].click();
    expect(get("#menu-dialog").open).toBe(true);
    expect(get("#play-options").hidden).toBe(false);
    expect(tiles[0].classes.has("selected")).toBe(true);
    menu.worldSetupError("Invalid save");
    expect(get("#world-setup-error").textContent).toBe("Invalid save");
    expect(get("#world-setup-error").hidden).toBe(false);
    get("#random-seed").click();
    expect(get("#world-setup-error").hidden).toBe(true);
    // Main's successful play callback owns closing the dialog, not the menu click.
    get("#play-button").click();
    expect(get("#menu-dialog").open).toBe(true);
    menu.closeWorldSetup();
    expect(get("#menu-dialog").open).toBe(false);
    expect(tiles[0].classes.has("selected")).toBe(false);
  });
  it("reuses settings, opens shop categories, and gives unavailable pet feedback", () => {
    const {get, openSettings} = harness();
    get("#settings-button").click();
    expect(openSettings).toHaveBeenCalledOnce();
    get("#shop-button").click();
    expect(get("#shop-options").hidden).toBe(false);
    expect(get("#shop-options").children).toHaveLength(2);
    get("#dialog-close").click();
    for (const name of ["pet"]) {
      get(`#${name}-button`).click();
      expect(get("#menu-dialog").open).toBe(true);
      expect(get("#play-options").hidden).toBe(true);
      expect(get("#dialog-message").textContent).toContain("not available");
      get("#dialog-close").click();
      expect(get("#menu-dialog").open).toBe(false);
    }
  });
  it("keeps multiline biography in place and languages accessible from the compact profile", () => {
    const {get}=harness();
    get("#profile-button").click();
    get("#profile-edit").click();
    const biography="1\n".repeat(55).trim();
    get("#profile-name").value="Ever";
    get("#profile-bio").value=biography;
    get("#profile-language").value="Hindi";
    get("#profile-language-add").click();
    get("#profile-save").click();
    expect(get("#profile-overview").attributes.get("data-editing")).toBe("false");
    expect(get("#profile-bio-display").textContent).toBe(biography);
    expect(get("#profile-overview").hidden).toBe(false);
    get("#profile-languages-full").click();
    expect(get("#profile-detail-extra").children[0].textContent).toBe("Hindi");
  });
  it("opens the rewarded ad placeholder without launching a game or granting coins", () => {
    const {get,menu,storage} = harness();
    const before = [...storage.entries()];
    get("#reward-ad-button").click();
    expect(get("#menu-dialog").open).toBe(true);
    expect(get("#dialog-title").textContent).toBe("Watch Ad");
    expect(get("#dialog-message").textContent).toContain("No coins have been awarded.");
    expect(menu.canLaunch()).toBe(false);
    expect([...storage.entries()]).toEqual(before);
    get("#dialog-close").click();
    expect(get("#menu-dialog").open).toBe(false);
  });
  it("opens activity panels without changing gameplay or generating rewards", () => {
    const {get,menu}=harness();
    for(const [id,title] of [["book","Legal documents"],["mission","Missions"],["wheel","Royale"],["battle-pass","Battle Pass"],["calendar","Event calendar"]]){
      get("#"+id+"-button").click();
      expect(get("#dialog-title").textContent).toBe(title);
      expect(get("#activity-options").hidden).toBe(false);
      expect(menu.canLaunch()).toBe(false);
      get("#dialog-close").click();
      expect(get("#activity-options").hidden).toBe(true);
    }
  });
  it("routes mail and notifications independently from friends", () => {
    const {get} = harness();
    get("#friends-button").click();
    expect(get("#friends-options").hidden).toBe(false);
    expect(get("#mail-options").hidden).toBe(true);
    expect(get("#notifications-options").hidden).toBe(true);
    get("#dialog-close").click();
    get("#mail-button").click();
    expect(get("#mail-options").hidden).toBe(false);
    expect(get("#friends-options").hidden).toBe(true);
    get("#dialog-close").click();
    get("#notifications-button").click();
    expect(get("#notifications-options").hidden).toBe(false);
    expect(get("#mail-options").hidden).toBe(true);
    get("#dialog-close").click();
    get("#profile-button").click();
    get("#profile-mail").click();
    get("#profile-open-mail").click();
    expect(get("#mail-options").hidden).toBe(false);
    expect(get("#profile-options").hidden).toBe(true);
  });
  it("shows saved worlds and selects a real seed", async () => {
    const {tiles,get} = harness();
    tiles[0].click();
    expect(get("#saved-world-select").disabled).toBe(true);
    await Promise.resolve(); await Promise.resolve();
    expect(get("#saved-world-select").disabled).toBe(false);
    expect(get("#saved-world-select").children.map(o=>o.value)).toEqual(["","alpha"]);
    get("#saved-world-select").value="alpha"; get("#saved-world-select").dispatch("change");
    expect(get("#world-seed").value).toBe("alpha");
  });
  it("saves a local name, cancels uncommitted edits and exposes honest friends panel", async () => {
    const {get,storage} = harness();
    get("#profile-button").click();
    expect(get("#profile-options").hidden).toBe(false);
    get("#profile-edit").click();get("#profile-name").value=" Ever ";get("#profile-save").click();
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile.name).toBe("Ever");
    expect(get("#profile-status").textContent).toBe("Profile saved.");
    await Promise.resolve(); await Promise.resolve();
    expect(get("#profile-world-count").textContent).toContain("1");
    get("#profile-name").value="Unsaved";get("#dialog-close").click();
    get("#profile-button").click();
    expect(get("#profile-name").value).toBe("Ever");
    get("#dialog-close").click();get("#friends-button").click();
    expect(get("#friends-options").hidden).toBe(false);
    expect(get("#profile-options").hidden).toBe(true);
    expect(get("#dialog-message").textContent).toContain("unavailable");
  });
  it("isolates the profile editor from the dashboard and resets it on close", () => {
    const {get,storage}=harness();
    get("#profile-button").click();
    expect(get("#profile-editor").hidden).toBe(true);
    get("#profile-edit").click();
    expect(get("#profile-overview").hidden).toBe(true);
    expect(get("#profile-editor").hidden).toBe(false);
    expect(get("#profile-edit-actions").hidden).toBe(false);
    get("#profile-name").value="ab";
    get("#profile-save").click();
    expect(get("#profile-editor").hidden).toBe(false);
    expect(storage.has(PROFILE_KEY)).toBe(false);
    get("#profile-name").value="Ever";
    get("#profile-save").click();
    expect(get("#profile-editor").hidden).toBe(true);
    expect(get("#profile-overview").hidden).toBe(false);
    get("#profile-edit").click();
    get("#profile-bio").value="Unsaved";
    get("#dialog-close").click();
    get("#profile-button").click();
    expect(get("#profile-editor").hidden).toBe(true);
    expect(get("#profile-bio").value).not.toBe("Unsaved");
  });
  it("edits and cancels profile details and opens honest collection previews", () => {
    const {get, storage} = harness();
    get("#profile-button").click();
    expect(get("#profile-display-name").textContent).toBe("Choose a username");
    expect(get("#profile-edit-actions").hidden).toBe(true);
    get("#profile-edit").click();
    expect(get("#profile-bio-editor").hidden).toBe(false);
    get("#profile-name").value = "Ever";
    get("#profile-bio").value = "Building worlds";
    get("#profile-language").value = "Hindi";
    get("#profile-language-add").click();
    get("#profile-save").click();
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile).toMatchObject({name:"Ever",bio:"Building worlds",languages:["Hindi"]});
    expect(get("#profile-bio-display").textContent).toBe("Building worlds");
    expect(get("#profile-language-display").textContent).toBe("Hindi");
    get("#profile-edit").click();
    get("#profile-bio").value = "Discard me";
    get("#profile-stats").click();
    expect(get("#profile-detail-view").hidden).toBe(true);
    get("#profile-cancel").click();
    expect(get("#profile-bio").value).toBe("Building worlds");
    for (const [id, heading] of [["achievements","Achievements"],["trophies","Trophies"],["medals","Medals"],["stats","Stats"],["status-card","Status"],["game-day","Game Day"],["reddit","Reddit"]]) {
      get("#profile-"+id).click();
      expect(get("#profile-overview").hidden).toBe(true);
      expect(get("#profile-detail-view").hidden).toBe(false);
      expect(get("#profile-detail-title").textContent).toBe(heading);
      get("#profile-back").click();
      expect(get("#profile-overview").hidden).toBe(false);
    }
    get("#dialog-close").click();
    get("#profile-button").click();
    expect(get("#profile-bio-display").textContent).toBe("Building worlds");
    expect(get("#profile-detail-view").hidden).toBe(true);
  });
  it("validates username and bio, persists multiple languages and preferred presence across remount", () => {
    const {get,storage} = harness();
    get("#profile-button").click();
    get("#profile-edit").click();
    get("#profile-name").value = "ab";
    get("#profile-save").click();
    expect(get("#profile-name").attributes.get("aria-invalid")).toBe("true");
    expect(storage.has(PROFILE_KEY)).toBe(false);
    get("#profile-name").value = "Ever_1";
    get("#profile-bio").value = "x".repeat(151);
    get("#profile-save").click();
    expect(get("#profile-status").textContent).toContain("150");
    get("#profile-bio").value = "Hello";
    get("#profile-bio").dispatch("input");
    expect(get("#profile-bio-count").textContent).toBe("5 / 150");
    get("#profile-bio").value="a".repeat(180);
    get("#profile-bio").dispatch("input");
    expect(get("#profile-bio").value).toHaveLength(150);
    get("#profile-bio").value="Hello";
    for (const value of ["English","Hindi","Hindi","Marathi"]) {
      get("#profile-language").value = value;
      get("#profile-language-add").click();
    }
    expect(get("#profile-language-chips").children.map(chip => chip.textContent)).toEqual(["English ×","Hindi ×","Marathi ×"]);
    get("#profile-language-chips").children[2].click();
    get("#profile-presence").value = "dnd";
    get("#profile-save").click();
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile).toMatchObject({name:"Ever_1",bio:"Hello",languages:["English","Hindi"],presence:"dnd"});
    const reloaded = harness(false,undefined,[],storage).get;
    reloaded("#profile-button").click();
    expect(reloaded("#profile-language-display").textContent).toBe("English, Hindi");
    expect(reloaded("#profile-presence-display").textContent).toContain("Do not disturb");
    reloaded("#profile-edit").click();
    reloaded("#profile-language-chips").children[0].click();
    reloaded("#profile-cancel").click();
    expect(reloaded("#profile-language-display").textContent).toBe("English, Hindi");
  });
  it("selects a supplied About me background separately from the Cover", async () => {
    const storage=new Map([["blockxy.social.device.v1","a".repeat(64)]]);
    const requests:string[]=[];
    const item={id:"event-art",name:"Event art",image:"/profile-art/event-art.webp"};
    vi.stubGlobal("fetch",vi.fn(async (_url,init)=>{
      const {op}=JSON.parse(init.body);requests.push(op);
      return {ok:true,json:async()=>op==="profile-backgrounds"?{items:[item],selected:"",aboutSelected:""}:op==="community-profile-posts"?{posts:[]}:{ok:true}};
    }));
    const {get}=harness(false,undefined,[],storage);
    get("#profile-button").click();
    get("#profile-about-background").click();
    await vi.waitFor(()=>expect(get("#profile-detail-extra").children[1].children.some(c=>c.textContent==="Event art")).toBe(true));
    get("#profile-detail-extra").children[1].children.find(c=>c.textContent==="Event art")!.click();
    await vi.waitFor(()=>expect(get("#profile-about-art").hidden).toBe(false));
    expect(get("#profile-cover-image").hidden).toBe(true);
    expect(requests).toContain("profile-about-background-select");
    expect(requests).not.toContain("profile-background-select");
  });
  it("shows the latest owned Social post and opens the full list", async () => {
    const storage=new Map([["blockxy.social.device.v1","a".repeat(64)]]);
    const posts=[{id:"1",body:"My private post",visibility:"private",at:100,likes:0,commentCount:0},
      {id:"2",body:"My public post",visibility:"public",at:90,likes:3,commentCount:2}];
    vi.stubGlobal("fetch",vi.fn(async (_url,init)=>({ok:true,json:async()=>JSON.parse(init.body).op==="community-profile-posts"?{posts}:{items:[],selected:""}})));
    const {get}=harness(false,undefined,[],storage);
    get("#profile-button").click();
    await vi.waitFor(()=>expect(get("#profile-community-preview").textContent).toBe("My private post"));
    expect(get("#profile-community-summary").textContent).toBe("2 posts · Private");
    get("#profile-community-posts").click();
    await vi.waitFor(()=>expect(get("#profile-detail-extra").children).toHaveLength(3));
    expect(get("#profile-detail-title").textContent).toBe("Social");
    expect(get("#profile-detail-extra").children[2].children[1].textContent).toBe("My public post");
  });
  it("renders the four preferred-presence icons with accessible labels", () => {
    const {get} = harness();
    get("#profile-button").click();
    const icon = get("#profile-presence-wrap");
    expect(icon.attributes.get("data-presence")).toBe("offline");
    expect(icon.attributes.get("aria-label")).toBe("Offline");
    for (const [value, label] of [["online","Online"],["idle","Idle"],["dnd","Do not disturb"],["","Offline"]]) {
      get("#profile-edit").click();
      get("#profile-name").value = "Ever_1";
      get("#profile-presence").value = value;
      get("#profile-save").click();
      expect(icon.attributes.get("data-presence")).toBe(value || "offline");
      expect(icon.attributes.get("aria-label")).toBe(label);
    }
  });
  it("adds, edits and removes local social links and rejects mismatched platforms", () => {
    const {get,storage} = harness();
    get("#profile-button").click();
    expect(get("#profile-instagram").hidden).toBe(true);
    get("#profile-manage-social").click();
    expect(get("#profile-instagram").hidden).toBe(false);
    get("#profile-instagram").click();
    expect(get("#profile-detail-social").hidden).toBe(false);
    expect(get("#profile-social-visit").hidden).toBe(true);
    get("#profile-social-url").value = "https://example.com/user";
    get("#profile-social-save").click();
    expect(get("#profile-social-feedback").textContent).toContain("valid HTTPS Instagram");
    expect(storage.has(PROFILE_KEY)).toBe(false);
    get("#profile-social-url").value = "https://www.instagram.com/ever/?source=test";
    get("#profile-social-save").click();
    expect(get("#profile-social-visit").attributes.get("href")).toBe("https://www.instagram.com/ever/");
    get("#profile-social-url").value = "https://www.instagram.com/another/";
    get("#profile-social-save").click();
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile.socialLinks.Instagram).toBe("https://www.instagram.com/another/");
    get("#profile-back").click();
    expect(get("#profile-social-list").attributes.get("data-count")).toBe("1");
    expect(get("#profile-youtube").hidden).toBe(true);
    get("#profile-instagram").click();
    expect(get("#profile-social-url").value).toBe("https://www.instagram.com/another/");
    get("#profile-social-remove").click();
    expect(get("#profile-social-visit").hidden).toBe(true);
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile.socialLinks).toBeUndefined();
  });
  it("opens independent empty states and updates collection and mailbox filters", () => {
    const {get} = harness();
    get("#profile-button").click();
    get("#profile-achievements").click();
    get("#profile-collection-earned").click();
    expect(get("#profile-collection-empty-title").textContent).toBe("No unlocked achievements");
    get("#profile-back").click();
    get("#profile-stats").click();
    expect(get("#profile-detail-stats").hidden).toBe(false);
    expect(get("#profile-detail-collection").hidden).toBe(true);
    get("#profile-back").click();
    get("#profile-mail").click();
    expect(get("#profile-overview").hidden).toBe(false);
    get("#profile-status-card").click();
    get("#profile-gallery-video").click();
    expect(get("#profile-gallery-empty").textContent).toBe("No videos yet.");
  });
  it("previews only supplied camera captures and releases object URLs on filter and close", () => {
    const create = vi.spyOn(URL,"createObjectURL").mockReturnValue("blob:camera");
    const revoke = vi.spyOn(URL,"revokeObjectURL").mockImplementation(() => {});
    try {
      const {get} = harness(false,undefined,[
        {id:"s",kind:"screenshot",blob:new Blob(["image"],{type:"image/png"})},
        {id:"v",kind:"video",blob:new Blob(["video"],{type:"video/webm"})},
      ]);
      get("#profile-button").click();
      get("#profile-gallery-card").click();
      expect(get("#profile-gallery-list").children).toHaveLength(2);
      get("#profile-gallery-list").children[0].click();
      expect(get("#profile-capture-image").hidden).toBe(false);
      expect(get("#profile-capture-video").hidden).toBe(true);
      get("#profile-gallery-video").click();
      expect(revoke).toHaveBeenCalledWith("blob:camera");
      expect(get("#profile-gallery-list").children).toHaveLength(1);
      get("#profile-gallery-list").children[0].click();
      expect(get("#profile-capture-video").hidden).toBe(false);
      get("#dialog-close").click();
      expect(revoke).toHaveBeenCalledTimes(2);
      expect(create).toHaveBeenCalledTimes(2);
    } finally { create.mockRestore(); revoke.mockRestore(); }
  });
  it("records Game Day only when the world launch succeeds", () => {
    const {get,storage,tiles,menu}=harness();
    get("#profile-button").click();
    expect(get("#profile-first-play").textContent).toBe("Not recorded yet.");
    get("#dialog-close").click();
    tiles[0].click();
    expect(storage.has(FIRST_PLAY_KEY)).toBe(false);
    menu.closeWorldSetup();
    expect(storage.has(FIRST_PLAY_KEY)).toBe(false);
    menu.enteredWorld("alpha");
    expect(JSON.parse(storage.get("blockxy.play-activity.v1")!)).toEqual({[storage.get(FIRST_PLAY_KEY)!]:1});
    expect(storage.get(FIRST_PLAY_KEY)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const reloaded=harness(false,undefined,[],storage).get;
    reloaded("#profile-button").click();
    reloaded("#profile-game-day").click();
    expect(reloaded("#profile-first-play").textContent).toBe(storage.get(FIRST_PLAY_KEY));
    expect(reloaded("#profile-next-game-day").textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("loads persistent captures, publishes local status, unpublishes and confirms deletion", async () => {
    let records:ProfileCapture[]=[{id:"capture",kind:"screenshot",purpose:"status",blob:new Blob(["image"],{type:"image/png"}),published:false}];
    const library:CaptureLibrary={
      list:async()=>records.map(item=>({...item})),
      save:async()=>{throw Error("Not used");},
      publish:async(id,published)=>{records=records.map(item=>item.id===id?{...item,published,publishedAt:published?Date.now():undefined}:item);},
      remove:async id=>{records=records.filter(item=>item.id!==id);},
    };
    const {get}=harness(false,undefined,[],new Map(),library);
    get("#profile-button").click();get("#profile-status-card").click();
    await vi.waitFor(()=>expect(get("#profile-gallery-list").children).toHaveLength(1));
    get("#profile-gallery-list").children[0].click();
    get("#profile-capture-publish").click();
    await vi.waitFor(()=>expect(get("#profile-status-summary").textContent).toBe("1 local status"));
    expect(get("#profile-status-thumb").hidden).toBe(false);
    get("#profile-gallery-published").click();
    expect(get("#profile-gallery-list").children).toHaveLength(1);
    get("#profile-gallery-list").children[0].click();
    expect(get("#profile-capture-publish").textContent).toBe("Unpublish local status");
    get("#profile-capture-publish").click();
    await vi.waitFor(()=>expect(get("#profile-gallery-list").children).toHaveLength(0));
    get("#profile-gallery-all").click();
    get("#profile-gallery-list").children[0].click();
    get("#profile-capture-delete").click();
    expect(records).toHaveLength(1);
    expect(get("#profile-capture-delete").textContent).toBe("Confirm deletion");
    get("#profile-capture-delete").click();
    await vi.waitFor(()=>expect(get("#profile-status-summary").textContent).toBe("No active status"));
    expect(records).toHaveLength(0);
    expect(get("#profile-status-thumb").hidden).toBe(true);
  });
  it("ignores a camera gallery result after leaving the profile", async () => {
    let resolve!:(items:ProfileCapture[])=>void;
    const library:CaptureLibrary={list:()=>new Promise(r=>{resolve=r;}),save:async()=>{throw Error();},publish:async()=>{},remove:async()=>{}};
    const {get}=harness(false,undefined,[],new Map(),library);
    get("#profile-button").click();get("#profile-status-card").click();
    get("#dialog-close").click();get("#friends-button").click();
    resolve([{id:"late",kind:"video",blob:new Blob(["video"],{type:"video/webm"})}]);
    await Promise.resolve();await Promise.resolve();
    expect(get("#profile-gallery-list").children).toHaveLength(0);
    expect(get("#dialog-title").textContent).toBe("Friends");
  });
  it("does not apply results to a closed or switched dialog", async () => {
    let resolve!: (v: SavedWorldList)=>void;
    const pending = new Promise<SavedWorldList>(r=>resolve=r);
    const {get,tiles} = harness(false,()=>pending);
    tiles[0].click();get("#dialog-close").click();get("#friends-button").click();
    resolve({entries:[{seed:"late",local:true,checkpoint:false}],partial:false});
    await Promise.resolve();await Promise.resolve();
    expect(get("#saved-world-select").children).toHaveLength(0);
    expect(get("#dialog-title").textContent).toBe("Friends");
  });
  it("uses existing local room route without misleading seed controls", () => {
    const {tiles, get} = harness(true);
    tiles[0].click();
    expect(get("#dialog-title").textContent).toBe("Local room");
    expect(get(".seed-controls").hidden).toBe(true);
    expect(get("#play-button").textContent).toBe("Join room →");
  });
});
