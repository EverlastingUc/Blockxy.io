import {afterEach, describe, expect, it, vi} from "vitest";
import {GAME_SLOT_COUNT, menuSlots, mountMenu} from "./menu";
import {PROFILE_KEY, type SavedWorldList} from "./menu-data";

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

function harness(online = false, savedWorlds: () => Promise<SavedWorldList> = async () => ({entries: [{seed:"alpha",local:true,checkpoint:false}],partial:false})) {
  const elements = new Map<string, MenuElement>();
  const get = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, new MenuElement());
    return elements.get(selector)!;
  };
  vi.stubGlobal("document", {querySelector: get, createElement: () => new MenuElement()});
  const openSettings = vi.fn();
  const storage = new Map<string,string>();
  const profileStorage = {getItem: (key:string) => storage.get(key)??null, setItem: (key:string,value:string) => {storage.set(key,value);}};
  const menu = mountMenu({openSettings, online, savedWorlds, profileStorage});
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
  it("reuses real settings and gives unavailable shop/pet feedback", () => {
    const {get, openSettings} = harness();
    get("#settings-button").click();
    expect(openSettings).toHaveBeenCalledOnce();
    for (const name of ["shop", "pet"]) {
      get(`#${name}-button`).click();
      expect(get("#menu-dialog").open).toBe(true);
      expect(get("#play-options").hidden).toBe(true);
      expect(get("#dialog-message").textContent).toContain("not available");
      get("#dialog-close").click();
      expect(get("#menu-dialog").open).toBe(false);
    }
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
    get("#profile-name").value=" Ever ";get("#profile-save").click();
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
    get("#profile-save").click();
    expect(JSON.parse(storage.get(PROFILE_KEY)!).profile).toMatchObject({name:"Ever",bio:"Building worlds",language:"Hindi"});
    expect(get("#profile-bio-display").textContent).toBe("Building worlds");
    expect(get("#profile-language-display").textContent).toBe("Hindi");
    get("#profile-edit").click();
    get("#profile-bio").value = "Discard me";
    get("#profile-stats").click();
    expect(get("#profile-detail-view").hidden).toBe(true);
    get("#profile-cancel").click();
    expect(get("#profile-bio").value).toBe("Building worlds");
    for (const [id, heading] of [["achievements","Achievements"],["trophies","Trophies"],["medals","Medals"],["stats","Stats"],["status-card","Status"],["mail","Blockxymail"],["game-day","Game Day"],["reddit","Reddit"]]) {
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
