import {afterEach, describe, expect, it, vi} from "vitest";
import {GAME_SLOT_COUNT, menuSlots, mountMenu} from "./menu";

// Minimal DOM contract double tests event wiring without a browser or GPU.
class MenuElement {
  type = "";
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
  append(...children: MenuElement[]) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  addEventListener(name: string, listener: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }
  dispatch(name: string) { for (const listener of this.listeners.get(name) ?? []) listener(); }
  click() { if (!this.disabled) this.dispatch("click"); }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch("close"); }
}

function harness(online = false) {
  const elements = new Map<string, MenuElement>();
  const get = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, new MenuElement());
    return elements.get(selector)!;
  };
  vi.stubGlobal("document", {querySelector: get, createElement: () => new MenuElement()});
  const openSettings = vi.fn();
  const menu = mountMenu({openSettings, online});
  return {get, menu, openSettings, tiles: get("#game-grid").children};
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
  it("reuses real settings and gives unavailable profile/shop/pet feedback", () => {
    const {get, openSettings} = harness();
    get("#settings-button").click();
    expect(openSettings).toHaveBeenCalledOnce();
    for (const name of ["profile", "shop", "pet"]) {
      get(`#${name}-button`).click();
      expect(get("#menu-dialog").open).toBe(true);
      expect(get("#play-options").hidden).toBe(true);
      expect(get("#dialog-message").textContent).toContain("not available");
      get("#dialog-close").click();
      expect(get("#menu-dialog").open).toBe(false);
    }
  });
  it("uses existing local room route without misleading seed controls", () => {
    const {tiles, get} = harness(true);
    tiles[0].click();
    expect(get("#dialog-title").textContent).toBe("Local room");
    expect(get(".seed-controls").hidden).toBe(true);
    expect(get("#play-button").textContent).toBe("Join room →");
  });
});
