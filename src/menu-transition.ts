/** Anchor a short reveal to the focused activating control; keyboard/direct navigation
 * uses the same deterministic center fallback without extra animation work. */
export function setMenuRevealOrigin(dialog:HTMLElement){
  const rect=document.activeElement?.getBoundingClientRect?.();
  if(!rect||!dialog.style)return;
  dialog.style.setProperty("--reveal-x",`${rect.left+rect.width/2}px`);
  dialog.style.setProperty("--reveal-y",`${rect.top+rect.height/2}px`);
}
