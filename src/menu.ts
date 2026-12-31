import "./menu.css";
import {decodeAvatar, emptyProfile, readProfile, validateProfile, writeProfile, type LocalProfile, type SavedWorldList} from "./menu-data";

type MenuOptions = {
  openSettings: () => void;
  online?: boolean;
  profileStorage?: Pick<Storage, "getItem" | "setItem">;
  savedWorlds?: () => Promise<SavedWorldList>;
};

export const GAME_SLOT_COUNT = 18;

export function menuSlots(online = false) {
  return Array.from({ length: GAME_SLOT_COUNT }, (_, index) => index === 0
    ? { id: index, available: true, label: online ? "Local room" : "Voxel world" }
    : { id: index, available: false, label: `Unassigned game slot ${index + 1}` });
}

type Section = "play" | "profile" | "friends" | "message";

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
  const profileName = element<HTMLInputElement>("#profile-name"), profilePhoto = element<HTMLInputElement>("#profile-photo");
  const profilePreview = element<HTMLImageElement>("#profile-avatar-preview"), avatar = element<HTMLImageElement>("#avatar-image");
  const profileStatus = element("#profile-status"), profileCount = element("#profile-world-count");
  const profileSave = element<HTMLButtonElement>("#profile-save");
  const removePhoto = element<HTMLButtonElement>("#profile-photo-remove");
  let selected: HTMLButtonElement | undefined;
  let active: Section = "message", revision = 0, photoRevision = 0;
  let profile = options.profileStorage ? readProfile(options.profileStorage) : {...emptyProfile};
  let draft: LocalProfile = {...profile};

  function clearError() { error.textContent = ""; error.hidden = true; }
  function showMenuStatus(description: string) { menuStatus.textContent = description; menuStatus.hidden = !description; }
  function picture(img: HTMLImageElement, value: string) {
    img.hidden = !value;
    if (value) img.src = value; else img.removeAttribute("src");
  }
  avatar.addEventListener("error", () => { avatar.hidden = true; });
  profilePreview.addEventListener("error", () => { profilePreview.hidden = true; });
  picture(avatar, profile.avatar);

  function previewProfile() {
    picture(profilePreview, draft.avatar);
    removePhoto.disabled = !draft.avatar;
  }
  function open(name: string, description: string, section: Section = "message") {
    active = section; revision++; photoRevision++;
    dialog.setAttribute("data-section", section);
    if (section !== "play") { selected?.classList.remove("selected"); selected = undefined; }
    title.textContent = name; message.textContent = description;
    clearError(); showMenuStatus("");
    play.hidden = section !== "play";
    profilePanel.hidden = section !== "profile";
    friendsPanel.hidden = section !== "friends";
    if (!dialog.open) dialog.showModal();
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
      item.value = entry.seed; item.textContent = entry.seed;
      savedSelect.append(item);
    }
    savedSelect.disabled = list.entries.length === 0;
    syncSavedSeed();
    savedStatus.textContent = list.partial
      ? "Some browser storage is unavailable. Available entries are shown."
      : list.entries.length ? "" : "No saved worlds yet.";
  }
  async function refreshWorlds(section: "play" | "profile") {
    const token = revision;
    if (section === "play") {
      savedSelect.disabled = true; savedStatus.textContent = "Finding saved worlds…";
      savedSelect.replaceChildren();
    } else profileCount.textContent = "Checking saved worlds…";
    let result: SavedWorldList;
    try { result = await (options.savedWorlds?.() ?? Promise.resolve({entries: [], partial: true})); }
    catch { result = {entries: [], partial: true}; }
    if (token !== revision || !dialog.open || active !== section) return;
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
      const decoration = document.createElement("span");
      decoration.className = "tile-landscape";
      decoration.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "tile-name"; name.textContent = slot.label;
      const action = document.createElement("span");
      action.className = "tile-action"; action.textContent = "Play →";
      tile.append(decoration, name, action);
      tile.addEventListener("click", () => {
        selected = tile; tile.classList.add("selected");
        open(options.online ? "Local room" : "World setup",
          options.online ? "Join the existing local multiplayer room." : "Build or explore a voxel world. Choose a seed or a saved world.", "play");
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
    open("Profile", "Your profile is stored on this browser only.", "profile");
    draft = {...profile};
    profileName.value = draft.name; profilePhoto.value = "";
    profileStatus.textContent = ""; profileSave.disabled = false;
    previewProfile();
    void refreshWorlds("profile");
  });
  profilePhoto.addEventListener("change", async () => {
    const file = profilePhoto.files?.[0];
    profilePhoto.value = "";
    if (!file) return;
    const token = revision, photoToken = ++photoRevision;
    profileSave.disabled = true; profileStatus.textContent = "Preparing picture…";
    try {
      const value = await decodeAvatar(file);
      if (token !== revision || photoToken !== photoRevision || !dialog.open || active !== "profile") return;
      draft.avatar = value; previewProfile(); profileStatus.textContent = "Picture ready. Save profile to apply.";
    } catch (e) {
      if (token === revision && photoToken === photoRevision && dialog.open) profileStatus.textContent = e instanceof Error ? e.message : "Could not read picture.";
    } finally {
      if (token === revision && photoToken === photoRevision && dialog.open) profileSave.disabled = false;
    }
  });
  removePhoto.addEventListener("click", () => {
    photoRevision++; draft.avatar = ""; previewProfile(); profileSave.disabled = false;
    profileStatus.textContent = "Picture removed from draft. Save profile to apply.";
  });
  profileSave.addEventListener("click", () => {
    const next = validateProfile({...draft, name: profileName.value});
    if (!options.profileStorage || !writeProfile(options.profileStorage, next)) {
      profileStatus.textContent = "Could not save profile. Check browser storage."; return;
    }
    profile = next; draft = {...next}; profileName.value = next.name;
    picture(avatar, next.avatar); previewProfile(); profileStatus.textContent = "Profile saved.";
  });
  element("#friends-button").addEventListener("click", () =>
    open("Friends", "Friend requests and online status are unavailable until the friends service exists.", "friends"));
  element("#settings-button").addEventListener("click", () => { showMenuStatus(""); options.openSettings(); });
  element("#shop-button").addEventListener("click", () => open("Shop", "The shop is not available yet."));
  element("#pet-button").addEventListener("click", () => open("Pet", "Pet features are not available yet."));
  element("#dialog-close").addEventListener("click", () => dialog.close());
  seed.addEventListener("input", () => { clearError(); syncSavedSeed(); });
  seed.addEventListener("keydown", event => { if (event.key === "Enter" && !playButton.disabled) { event.preventDefault(); playButton.click(); } });
  element("#random-seed").addEventListener("click", () => { clearError(); syncSavedSeed(); });
  savedSelect.addEventListener("change", () => {
    if (savedSelect.value) seed.value = savedSelect.value;
    clearError(); syncSavedSeed();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    revision++; photoRevision++; selected?.classList.remove("selected"); selected = undefined; clearError();
  });

  return {
    closeWorldSetup() { if (dialog.open) dialog.close(); showMenuStatus("Opening world…"); },
    clearMenuStatus() { showMenuStatus(""); },
    entryError(description: string) { showMenuStatus(description); },
    worldSetupError(description: string) { error.textContent = description; error.hidden = false; },
  };
}
