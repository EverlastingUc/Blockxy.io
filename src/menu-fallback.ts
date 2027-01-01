import {mountToolkit,mountToolkitEffects} from "./settings/toolkit";
import {mountMenu} from "./menu";
import {mountSettings} from "./settings/panel";
import {loadPreferences,savePreferences,type Preferences} from "./settings/preferences";
import {listSavedWorlds} from "./menu-data";
import {checkpointKeys} from "./world/archive";
import {LocalCaptureLibrary} from "./profile-captures";
let preferences=loadPreferences(localStorage);
function apply(p:Preferences){
  preferences=structuredClone(p);
  document.body.classList.toggle("theme-dark",p.theme==="dark");
  document.body.classList.toggle("settings-contrast",p.highContrast);
  document.body.classList.toggle("settings-large",p.largeText);
  document.body.classList.toggle("settings-reduced",p.reducedMotion||matchMedia("(prefers-reduced-motion: reduce)").matches);
  document.body.classList.toggle("menu-static",!p.menuMotion||p.lowMemory);
  toolkitEffects.refresh();
  document.documentElement.style.setProperty("--text-scale",String(p.textScale/100*(p.largeText?1.2:1)));
}
const settings=mountSettings(()=>preferences,p=>{
  apply(p);const saved=savePreferences(localStorage,p);if(saved)void menu.syncFriendPreference().catch(()=>undefined);return saved;
},()=>{},root=>{const message=document.createElement("p");message.textContent="World tools require WebGL2.";root.append(message);},()=>"unavailable",()=>({description:"WebGL2 is unavailable in this browser.",tier:"Low"}));
const menu=mountMenu({openSettings:settings.open,closeSettings:settings.close,profileStorage:localStorage,captureLibrary:new LocalCaptureLibrary(),savedWorlds:()=>listSavedWorlds(localStorage,checkpointKeys)});
const play=document.querySelector<HTMLButtonElement>("#play-button")!;
play.addEventListener("click",()=>menu.worldSetupError("WebGL2 is unavailable in this browser. Open Blockxy on a WebGL2-capable device to play."));
document.querySelector("#menu-status")!.textContent="WebGL2 unavailable · interface preview only";
(document.querySelector("#menu-status") as HTMLElement).hidden=false;
const toolkitEffects=mountToolkitEffects(()=>preferences,()=>false);
const toolkit=mountToolkit(()=>preferences,enabled=>{const p={...preferences,keyboardEnabled:enabled};apply(p);savePreferences(localStorage,p);},()=>!settings.isOpen(),()=>{});
const toolkitButton=document.createElement("button");toolkitButton.type="button";toolkitButton.className="toolkit-touch-open";toolkitButton.textContent="Toolkit";toolkitButton.title="Open toolkit (J)";toolkitButton.onclick=toolkit.open;document.querySelector("#game")!.append(toolkitButton);
apply(preferences);
