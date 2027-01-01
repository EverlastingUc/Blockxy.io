/** Render a level and the fraction of XP earned toward the next level. */
export function renderProfileLevel(badge: HTMLElement, level: number, progress: number) {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const fraction = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const number = badge.querySelector("strong");
  if (number) number.textContent = String(safeLevel);
  badge.style.setProperty("--level-progress", `${fraction * 100}%`);
  const label = `Level ${safeLevel}, ${Math.round(fraction * 100)}% to next level`;
  badge.setAttribute("aria-label", label);
  badge.title = label;
}
