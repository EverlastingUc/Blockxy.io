import "./menu.css";

type MenuOptions = {
  openSettings: () => void;
  online?: boolean;
};

export const GAME_SLOT_COUNT = 18;

export function menuSlots(online = false) {
  return Array.from({ length: GAME_SLOT_COUNT }, (_, index) => index === 0
    ? { id: index, available: true, label: online ? "Local room" : "Voxel world" }
    : { id: index, available: false, label: `Unassigned game slot ${index + 1}` });
}

export function mountMenu(options: MenuOptions) {
  const element = <T extends HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!;
  const dialog = element<HTMLDialogElement>("#menu-dialog");
  const title = element("#dialog-title");
  const message = element("#dialog-message");
  const play = element("#play-options");
  const error = element("#world-setup-error");
  const seedControls = element(".seed-controls");
  const playButton = element<HTMLButtonElement>("#play-button");
  let selected: HTMLButtonElement | undefined;

  function clearError() {
    error.textContent = "";
    error.hidden = true;
  }

  function open(name: string, description: string, section?: "play") {
    title.textContent = name;
    message.textContent = description;
    clearError();
    play.hidden = section !== "play";
    if (!dialog.open) dialog.showModal();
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
      name.className = "tile-name";
      name.textContent = slot.label;
      const action = document.createElement("span");
      action.className = "tile-action";
      action.textContent = "Play →";
      tile.append(decoration, name, action);
      tile.addEventListener("click", () => {
        selected = tile;
        tile.classList.add("selected");
        open(options.online ? "Local room" : "World setup",
          options.online ? "Join the existing local multiplayer room." : "Choose a seed to create or reopen a world.", "play");
      });
    } else {
      tile.classList.add("unassigned");
      tile.textContent = "?";
    }
    grid.append(tile);
  }

  seedControls.hidden = !!options.online;
  if (options.online) playButton.textContent = "Join room →";
  element("#profile-button").addEventListener("click", () =>
    open("Profile", "Profile features are not available yet."));
  element("#settings-button").addEventListener("click", options.openSettings);
  element("#shop-button").addEventListener("click", () =>
    open("Shop", "The shop is not available yet."));
  element("#pet-button").addEventListener("click", () =>
    open("Pet", "Pet features are not available yet."));
  element("#dialog-close").addEventListener("click", () => dialog.close());
  element("#world-seed").addEventListener("input", clearError);
  element("#random-seed").addEventListener("click", clearError);
  dialog.addEventListener("close", () => {
    selected?.classList.remove("selected");
    selected = undefined;
    clearError();
  });

  return {
    closeWorldSetup() { if (dialog.open) dialog.close(); },
    worldSetupError(description: string) {
      error.textContent = description;
      error.hidden = false;
    },
  };
}
