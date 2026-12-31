import "./menu.css";

type MenuOptions = {
  getDistance: () => number;
  setDistance: (distance: number) => void;
};

export function mountMenu(options: MenuOptions): void {
  const element = <T extends HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!;
  const dialog = element<HTMLDialogElement>("#menu-dialog");
  const title = element("#dialog-title");
  const message = element("#dialog-message");
  const play = element("#play-options");
  const settings = element("#settings-options");
  const distance = element<HTMLInputElement>("#menu-distance");
  const value = element<HTMLOutputElement>("#distance-value");

  function open(name: string, description: string, section?: "play" | "settings") {
    title.textContent = name;
    message.textContent = description;
    play.hidden = section !== "play";
    settings.hidden = section !== "settings";
    if (section === "settings") {
      distance.value = String(options.getDistance());
      value.value = distance.value;
    }
    if (!dialog.open) dialog.showModal();
  }

  const grid = element("#game-grid");
  for (let index = 0; index < 18; index++) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "game-tile";
    tile.textContent = "?";
    tile.setAttribute("aria-label", index === 0 ? "Open world setup" : `Unassigned game slot ${index + 1}`);
    tile.addEventListener("click", () => {
      if (index === 0) open("World setup", "Open the existing voxel world using a seed.", "play");
      else open("Game slot", "This slot has no game assigned yet.");
    });
    grid.append(tile);
  }

  element("#profile-button").addEventListener("click", () =>
    open("Profile", "Profile features are not available yet."));
  element("#settings-button").addEventListener("click", () =>
    open("Settings", "Adjust the world rendering distance.", "settings"));
  element("#shop-button").addEventListener("click", () =>
    open("Shop", "The shop is not available yet."));
  element("#pet-button").addEventListener("click", () =>
    open("Pet", "Pet features are not available yet."));
  element("#dialog-close").addEventListener("click", () => dialog.close());
  element("#play-button").addEventListener("click", () => dialog.close());
  distance.addEventListener("input", () => {
    options.setDistance(Number(distance.value));
    value.value = distance.value;
  });
}
