/** Anchor a short reveal to the focused activating control; keyboard/direct navigation
 * uses the same deterministic center fallback without extra animation work. */
export function setMenuRevealOrigin(dialog:HTMLElement){
  const rect=document.activeElement?.getBoundingClientRect?.();
  if(!rect||!dialog.style)return;
  dialog.style.setProperty("--reveal-x",`${rect.left+rect.width/2}px`);
  dialog.style.setProperty("--reveal-y",`${rect.top+rect.height/2}px`);
}

const closingPages=new WeakMap<HTMLDialogElement,()=>void>();

/** Keep the dialog and its current content alive until the reverse reveal ends. */
export function closeMenuPage(dialog:HTMLDialogElement){
  if(!dialog.open||closingPages.has(dialog))return;
  if(typeof dialog.animate!=="function"||!dialog.hasAttribute("data-page")||
    !matchMedia("(prefers-reduced-motion: no-preference)").matches||
    document.body.classList.contains("settings-reduced")||document.body.classList.contains("menu-static")){
    dialog.close();return;
  }
  const style=getComputedStyle(dialog);
  const origin=`at ${style.getPropertyValue("--reveal-x").trim()||"50%"} ${style.getPropertyValue("--reveal-y").trim()||"50%"}`;
  // Sample the current frame so an early close never jumps to a fully opened page.
  const from=style.clipPath==="none"?`circle(150% ${origin})`:style.clipPath;
  const opacity=style.opacity;
  dialog.setAttribute("data-closing","");
  dialog.inert=true;
  const animation=dialog.animate([
    {clipPath:from,opacity},{clipPath:`circle(0px ${origin})`,opacity:.75}
  ],{duration:650,easing:"cubic-bezier(.65,0,.58,1)",fill:"forwards"});
  const finish=()=>{
    if(!closingPages.delete(dialog))return;
    clearTimeout(timeout);
    // Close before removing the final animation frame to prevent a flash.
    if(dialog.open)dialog.close();
    animation.cancel();
    dialog.removeAttribute("data-closing");
    dialog.inert=false;
  };
  const timeout=setTimeout(finish,750);
  closingPages.set(dialog,finish);
  void animation.finished.then(finish,finish);
}

/** Route changes and world launch must not wait on a visual transition. */
export function closeMenuImmediately(dialog:HTMLDialogElement){
  const finish=closingPages.get(dialog);
  if(finish)finish();else if(dialog.open)dialog.close();
}

export function isMenuClosing(dialog:HTMLDialogElement){return closingPages.has(dialog);}
