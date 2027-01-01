import {renderKeyboardConfig} from "./toolkit-keyboard";
import {renderTrailConfig} from "./toolkit-trail";
import {validateKeyboardLayout,validateTrailOptions} from "./toolkit-options";
import {renderToolkitConfig} from "./toolkit";
import {importRaster,BLOCK_ATLAS_SIZE} from "./texture-custom";
import {TOOL_IDS} from "./toolkit-model";
import {setMenuRevealOrigin,closeMenuPage,closeMenuImmediately,isMenuClosing} from "../menu-transition";
import {mountActivities} from "../menu-activities";
import {activePad,padDefaults,padLabels,remapPad,type PadAction} from "./gamepad";
import {History} from "./hud-share";
import { validateCore, exportPreferences, importPreferences, categories, defaults, presets, presetName, validate, type Preferences, type Field } from "./preferences";
import {actionLabels,bindingLabel,changeBinding,canonicalKey,keyDefaults,type Action} from "./input";
import {renderHudEditor} from "./hud-editor";
import {defaultProfiles} from "./hud-layout";

export function mountSettings(get:()=>Preferences, apply:(p:Preferences)=>boolean, preview:(p:Preferences)=>void, worldActions: (root:HTMLElement)=>void, getSeed:()=>string, deviceInfo:()=>{description:string;tier:keyof typeof presets},atlasTemplate?:()=>string) {
  const dialog=document.createElement("dialog");
  dialog.className="settings-dialog";
  dialog.setAttribute("aria-labelledby","settings-heading");
  dialog.innerHTML=`<header><h2 id="settings-heading">Settings</h2><button type="button" data-action="close" aria-label="Close settings">×</button></header>
  <input class="settings-search" type="search" aria-label="Search settings" placeholder="Search settings">
  <div class="settings-body"><nav aria-label="Settings categories"></nav><section class="settings-fields"></section></div>
  <p class="settings-status" role="status"></p>
  <footer><button data-action="undo">Undo change</button><button data-action="reset-category">Reset category</button><button data-action="reset-all">Reset all</button><button data-action="close">Cancel</button><button data-action="apply">Apply</button></footer>`;
  document.querySelector("#game")!.append(dialog);
  let draft=get(), active=0;
  let history=new History<Preferences>(),lastDraft=structuredClone(draft);
  function track(){if(JSON.stringify(draft)!==JSON.stringify(lastDraft)){history.record(lastDraft);lastDraft=structuredClone(draft);}const b=dialog.querySelector<HTMLButtonElement>("[data-action=undo]");if(b)b.disabled=!history.canUndo;}
  const mobile=matchMedia("(pointer: coarse)").matches;
  const visibleCategories=categories.filter(c=>c.name==="PC Controls"?!mobile:!["Mobile Controls","Custom HUD"].includes(c.name)||mobile);
  let capture:Action|undefined;
  const nav=dialog.querySelector("nav")!, content=dialog.querySelector<HTMLElement>(".settings-fields")!;
  const search=dialog.querySelector<HTMLInputElement>("input")!;
  const status=dialog.querySelector(".settings-status")!;
  function updateField(f:Field,value:unknown){
    draft=validate({...draft,[f.key]:value});
    track();status.textContent="";
    const preset=content.querySelector<HTMLSelectElement>("#graphics-preset");
    if(preset)preset.value=presetName(draft);
  }
  function row(f:Field){
    const div=document.createElement("div");div.className="settings-row";
    const desc=document.createElement("div"),label=document.createElement("label"), hint=document.createElement("small");
    label.htmlFor="setting-"+f.key;label.textContent=f.label;hint.textContent=f.description;desc.append(label,hint);
    div.append(desc);
    const current=draft[f.key];
    const input=document.createElement(f.choices||f.numbers?"select":"input");input.id=label.htmlFor;
    if(input instanceof HTMLSelectElement){
      for(const c of f.choices??f.numbers?.map(String)??[]){const option=new Option(c==="0"&&f.key==="fpsLimit"?"Unlimited":f.key==="theme"?c[0].toUpperCase()+c.slice(1):c,c);if(f.key==="texturePack"&&c==="custom"&&!draft.blockAtlas)option.disabled=true;input.add(option);}
      input.value=String(current);input.onchange=()=>{updateField(f,f.numbers?Number(input.value):input.value);input.value=String(draft[f.key]);if(f.key==="texturePack"&&input.value==="custom"&&!draft.blockAtlas)status.textContent="Import a block atlas to use the Custom pack.";};div.append(input);
    }else if(typeof current==="number"){
      const controls=document.createElement("div");controls.className="settings-range";
      input.type="range";input.min=String(f.min);input.max=String(f.max);input.step=String(f.step??1);input.value=String(current);
      const output=document.createElement("output");output.value=input.value;
      const sync=()=>{updateField(f,Number(input.value));output.value=String(draft[f.key]);};
      input.oninput=sync;
      const step=(direction:number)=>{const b=document.createElement("button");b.type="button";b.textContent=direction<0?"−":"+";b.setAttribute("aria-label",(direction<0?"Decrease ":"Increase ")+f.label);b.onclick=()=>{if(direction<0)input.stepDown();else input.stepUp();sync();};return b;};
      controls.append(step(-1),input,step(1),output);div.append(controls);
    }else if(typeof current==="boolean"){
      input.type="checkbox";input.checked=current;input.onchange=()=>updateField(f,input.checked);div.append(input);
    }else if(f.text){input.type="text";input.maxLength=128;input.value=String(current);input.oninput=()=>updateField(f,input.value);div.append(input);}
    else{input.type="color";input.value=current;input.oninput=()=>updateField(f,input.value);div.append(input);}
    return div;
  }
  let cpsPanel:ReturnType<typeof mountActivities>|undefined;
  function render(){
    cpsPanel?.close();cpsPanel=undefined;
    track();capture=undefined;content.oninput=null;nav.replaceChildren();content.replaceChildren();
    visibleCategories.forEach((c,i)=>{
      const b=document.createElement("button");b.textContent=c.name==="PC Controls"?"Keybinds":c.name;b.type="button";b.setAttribute("aria-pressed",String(i===active&&!search.value));
      b.onclick=()=>{active=i;search.value="";render();content.scrollTop=0;};nav.append(b);
    });
    const term=search.value.trim().toLowerCase();
    content.dataset.category=term?"":visibleCategories[active].name;
    const fields=term?visibleCategories.flatMap(c=>c.fields).filter(f=>(f.label+" "+f.description).toLowerCase().includes(term)):visibleCategories[active].fields;
    if(!term&&active===0){
      const div=document.createElement("div");div.className="settings-row";
      const label=document.createElement("label");label.textContent="Graphics preset";label.htmlFor="graphics-preset";
      const select=document.createElement("select");select.id=label.htmlFor;
      for(const n of ["Low","Medium","High","Custom"])select.add(new Option(n,n));
      select.value=presetName(draft);select.onchange=()=>{if(select.value in presets){draft={...draft,...presets[select.value as keyof typeof presets]};render();}else select.value=presetName(draft);};
      div.append(label,select);content.append(div);
    }
    if(!term&&visibleCategories[active].name==="Toolkit"){
      renderToolkitConfig(content,draft.toolkitOrder,toolkitOrder=>{draft={...draft,toolkitOrder};track();status.textContent="Wheel updated. Apply to save.";});
      for(const [title,prefix] of [["Paint","paint"],["Notepad","note"],["Keyboard","keyboard"]]){
        const section=document.createElement("section");section.className="toolkit-settings-section";
        const h=document.createElement("h3");h.className="toolkit-settings-heading";h.id="toolkit-section-"+prefix;h.textContent=title;
        section.setAttribute("aria-labelledby",h.id);
        section.append(h,...fields.filter(f=>f.key.startsWith(prefix)).map(row));
        if(prefix==="keyboard")renderKeyboardConfig(section,()=>draft,keyboardLayout=>{draft={...draft,keyboardLayout};track();});
        content.append(section);
      }
    }else content.append(...fields.map(row));
    if(!term&&visibleCategories[active].name==="Mouse Trail")renderTrailConfig(content,()=>draft,trailOptions=>{draft={...draft,trailOptions};track();});
    if(!fields.length&&term&&!["keybind","keybinds","controls"].includes(term))content.textContent="No matching settings.";
    if((!term&&visibleCategories[active].name==="PC Controls")||["keybind","keybinds","controls"].includes(term)){
      for(const action of Object.keys(keyDefaults) as Action[]){
        const row=document.createElement("div");row.className="settings-row";
        const label=document.createElement("span");label.textContent=actionLabels[action];
        const b=document.createElement("button");b.textContent=bindingLabel(draft.bindings[action]);b.setAttribute("aria-label","Change "+actionLabels[action]);b.onclick=()=>{capture=action;b.textContent=action==="Break"||action==="Place"?"Click mouse button":"Press key";status.textContent="Press Escape to cancel capture.";};
        const reset=document.createElement("button");reset.textContent="Reset";reset.onclick=()=>{const next=changeBinding(draft.bindings,action,keyDefaults[action]);if(next){draft={...draft,bindings:next};render();}else status.textContent="Default binding is in use. Reset the category to restore all keys.";};
        row.append(label,b,reset);content.append(row);
      }
    }
    if(!term&&visibleCategories[active].name==="Texture Packs"){
      const renderUpload=(kind:"cursor"|"blocks")=>{
        const section=document.createElement("section");section.className="texture-upload";
        const title=document.createElement("h3");title.textContent=kind==="cursor"?"Custom cursor":"Custom block atlas";
        const hint=document.createElement("p");hint.textContent=kind==="cursor"?"PNG, JPEG or WebP under 1 MB. Resized to 32 × 32 and stored only on this device.":"Use the original "+BLOCK_ATLAS_SIZE+" × "+BLOCK_ATLAS_SIZE+" atlas layout. Images stay on this device.";
        const key=kind==="cursor"?"cursorImage":"blockAtlas",image=draft[key];section.append(title,hint);
        if(image){const preview=document.createElement("img");preview.alt=kind==="cursor"?"Custom cursor preview":"Custom atlas preview";preview.src=image;section.append(preview);}
        const select=document.createElement("input");select.type="file";select.accept="image/png,image/jpeg,image/webp";select.setAttribute("aria-label",kind==="cursor"?"Upload custom cursor":"Upload block texture atlas");
        select.onchange=async()=>{const file=select.files?.[0];if(!file)return;const initialDraft=draft;select.disabled=true;try{const data=await importRaster(file,kind);if(!dialog.open||draft!==initialDraft||!section.isConnected)return;draft=validate({...draft,[key]:data,...(kind==="blocks"?{texturePack:"custom"}:{})});render();status.textContent="Imported locally. Apply to save.";}catch(e){status.textContent=e instanceof Error?e.message:"Invalid image.";}finally{select.disabled=false;}};
        const reset=document.createElement("button");reset.type="button";reset.textContent="Remove custom "+(kind==="cursor"?"cursor":"atlas");reset.disabled=!image;reset.onclick=()=>{draft={...draft,[key]:"",...(kind==="blocks"&&draft.texturePack==="custom"?{texturePack:"classic"}:{})};render();};
        section.append(select,reset);
        if(kind==="blocks"&&atlasTemplate){const download=document.createElement("button");download.type="button";download.textContent="Download original atlas template";download.onclick=()=>{const link=document.createElement("a");link.href=atlasTemplate();link.download="blockxy-block-atlas.png";link.click();};section.append(download);}
        else if(kind==="blocks"){const info=document.createElement("p");info.textContent="The original atlas template is available when WebGL2 gameplay is supported.";section.append(info);}
        content.append(section);
      };renderUpload("blocks");renderUpload("cursor");
    }
    if(!term&&visibleCategories[active].name==="Custom HUD"){
      const device=document.createElement("div");device.className="settings-row";const label=document.createElement("span");label.textContent="Device-specific layouts";device.append(label);content.append(device);
      function deviceSelectors(){device.replaceChildren(label);for(const key of ["portrait","landscape","tablet"] as const){
        const l=document.createElement("label");l.textContent=key;
        const select=document.createElement("select");select.add(new Option("Active layout","-1"));draft.hudProfiles.forEach((p,i)=>select.add(new Option(p.name,String(i))));select.value=String(draft.hudDevices[key]);
        select.onchange=()=>{draft.hudDevices[key]=Number(select.value);track();};l.append(select);device.append(l);
      }}
      deviceSelectors();
      renderHudEditor(content,draft.hudProfiles,draft.hudActive,(hudProfiles,hudActive)=>{
        if(hudProfiles.length!==draft.hudProfiles.length){for(const key of ["portrait","landscape","tablet"] as const){const old=draft.hudProfiles[draft.hudDevices[key]];draft.hudDevices[key]=old?hudProfiles.findIndex(p=>p.name===old.name):-1;}}
        draft={...draft,hudProfiles,hudActive};track();deviceSelectors();
      },()=>({touchSensitivity:draft.touchSensitivity,touchHorizontal:draft.touchHorizontal,touchVertical:draft.touchVertical}),p=>{draft=validate({...draft,...p});track();});
    }
    if(!term&&visibleCategories[active].name==="Sensitivity"){
      const keys=["sensitivity","horizontal","vertical","touchSensitivity","touchHorizontal","touchVertical","controllerSensitivity","controllerHorizontal","controllerVertical"] as const;
      for(const [name,value] of [["Low",45],["Medium",80],["High",135]] as const){
        const b=document.createElement("button");b.textContent=name;b.onclick=()=>{draft=validate({...draft,sensitivity:value,touchSensitivity:value,horizontal:100,vertical:100,touchHorizontal:100,touchVertical:100,controllerSensitivity:value,controllerHorizontal:100,controllerVertical:100});track();status.textContent=name+" sensitivity selected. Apply to save.";};content.append(b);
      }
      const save=document.createElement("button");save.textContent="Save custom preset";save.onclick=()=>{if(draft.sensitivityProfiles.length>=8){status.textContent="Up to eight custom presets.";return;}const name=prompt("Preset name");if(!name?.trim())return;draft={...draft,sensitivityProfiles:[...draft.sensitivityProfiles,{name:name.trim().slice(0,30),values:keys.map(k=>draft[k])}]};render();};content.append(save);
      draft.sensitivityProfiles.forEach((p,i)=>{const r=document.createElement("div");r.className="settings-row";const name=document.createElement("span");name.textContent=p.name;
        const load=document.createElement("button");load.textContent="Use";load.onclick=()=>{draft=validate({...draft,...Object.fromEntries(keys.map((k,j)=>[k,p.values[j]]))});track();status.textContent="Preset selected. Apply to save.";};
        const rename=document.createElement("button");rename.textContent="Rename";rename.onclick=()=>{const n=prompt("Preset name",p.name);if(n?.trim()){p.name=n.trim().slice(0,30);render();}};
        const remove=document.createElement("button");remove.textContent="Delete";remove.onclick=()=>{draft.sensitivityProfiles.splice(i,1);render();};r.append(name,load,rename,remove);content.append(r);
      });
      const area=document.createElement("div");area.className="sensitivity-test";area.tabIndex=0;area.textContent="Drag to test sensitivity";let x=0,y=0,px=0,py=0;area.onpointerdown=e=>{e.preventDefault();area.setPointerCapture(e.pointerId);px=e.clientX;py=e.clientY;};area.onpointermove=e=>{if(!area.hasPointerCapture(e.pointerId))return;e.preventDefault();const a=mobile?draft.touchSensitivity:draft.sensitivity;x+=(e.clientX-px)*a/80*(mobile?draft.touchHorizontal:draft.horizontal)/100;y+=(e.clientY-py)*a/80*(mobile?draft.touchVertical:draft.vertical)/100*(draft.invertY?-1:1);px=e.clientX;py=e.clientY;area.style.backgroundPosition=x+"px "+y+"px";};content.append(area);
    }
    if(!term&&visibleCategories[active].name==="World"){
      const seed=getSeed();const line=document.createElement("div");line.className="settings-row";const label=document.createElement("span");label.textContent="Override settings for "+seed;const enabled=document.createElement("input");enabled.type="checkbox";enabled.setAttribute("aria-label","World-specific override");const override=draft.worldPreferences.find(v=>v.seed===seed);enabled.checked=!!override;
      enabled.onchange=()=>{draft.worldPreferences=draft.worldPreferences.filter(v=>v.seed!==seed);if(enabled.checked){if(draft.worldPreferences.length>=32){status.textContent="World override limit reached.";enabled.checked=false;return;}draft.worldPreferences.push({seed,mode:draft.defaultMode==="survival"?"survival":"creative",autosave:draft.autosave,distance:draft.renderDistance});}render();};line.append(label,enabled);content.append(line);
      if(override){
        const v=override;const mode=document.createElement("select");mode.add(new Option("Creative","creative"));mode.add(new Option("Survival","survival"));mode.value=v.mode;mode.setAttribute("aria-label","World start mode");mode.onchange=()=>{v.mode=mode.value==="survival"?"survival":"creative";track();};content.append(mode);
        for(const [key,label,min,max,step] of [["distance","World render distance",1,12,1],["autosave","World autosave seconds",0,300,5]] as const){const l=document.createElement("label"),input=document.createElement("input");l.textContent=label;input.type="number";input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(v[key]);input.onchange=()=>{v[key]=Math.max(min,Math.min(max,Math.round((Number(input.value)||0)/step)*step));input.value=String(v[key]);track();};l.append(input);content.append(l);}
      }
      worldActions(content);
    }
    if(!term&&visibleCategories[active].name==="Controller"){
      const pad=activePad(),state=document.createElement("p");state.textContent=pad?"Connected: "+pad.id:"No controller detected. Press a controller button, then reopen this category.";content.append(state);
      const preset=document.createElement("button");preset.textContent="Standard controller preset";preset.onclick=()=>{draft.padBindings={...padDefaults};draft.padDeadzone=15;draft.padCurve=100;draft.padThreshold=55;render();};content.append(preset);
      const alternate=document.createElement("button");alternate.textContent="Swap triggers preset";alternate.onclick=()=>{draft.padBindings={...padDefaults,break:6,place:7};render();};content.append(alternate);
      for(const action of Object.keys(padDefaults) as PadAction[]){
        const row=document.createElement("div");row.className="settings-row";const label=document.createElement("label");label.textContent=padLabels[action];const select=document.createElement("select");select.setAttribute("aria-label",padLabels[action]+" controller binding");
        for(let i=0;i<Math.max(17,Math.min(32,pad?.buttons.length??17),draft.padBindings[action]+1);i++)select.add(new Option("Button "+i,String(i)));
        select.value=String(draft.padBindings[action]);select.onchange=()=>{const next=remapPad(draft.padBindings,action,Number(select.value));if(next){draft.padBindings=next;track();status.textContent="Controller binding changed.";}else{select.value=String(draft.padBindings[action]);status.textContent="Button already assigned.";}};label.append(select);row.append(label);content.append(row);
      }
      const b=document.createElement("button");b.textContent="Test vibration";b.disabled=!pad?.vibrationActuator;b.onclick=()=>{void activePad()?.vibrationActuator?.playEffect("dual-rumble",{duration:160,strongMagnitude:.3,weakMagnitude:.2}).catch(()=>{status.textContent="Vibration unavailable";});};content.append(b);
    }
    if(!term&&visibleCategories[active].name==="Profiles"){
      const button=(text:string,action:()=>void)=>{const b=document.createElement("button");b.textContent=text;b.onclick=action;return b;};
      content.append(button("Save current profile",()=>{if(draft.settingsProfiles.length>=6){status.textContent="Six profile limit reached.";return;}const name=prompt("Profile name");if(name?.trim()){draft.settingsProfiles.push({name:name.trim().slice(0,30),values:validateCore(draft)});render();}}));
      draft.settingsProfiles.forEach((p,i)=>{const row=document.createElement("div");row.className="settings-row";const label=document.createElement("span");label.textContent=p.name;row.append(label,button("Load",()=>{draft={...draft,...validateCore(p.values)};render();}),button("Rename",()=>{const name=prompt("Profile name",p.name);if(name?.trim()){p.name=name.slice(0,30);render();}}),button("Delete",()=>{draft.settingsProfiles.splice(i,1);render();}));content.append(row);});
      content.append(button("Export settings",()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([exportPreferences(draft)],{type:"application/json"}));a.download="blockxy-settings.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}),button("Import settings",()=>{const input=document.createElement("input");input.type="file";input.accept=".json";input.onchange=async()=>{try{const file=input.files?.[0];if(!file||file.size>2500000)throw Error();draft=importPreferences(await file.text());render();status.textContent="Imported into draft. Apply to save.";}catch{status.textContent="Invalid settings file.";}};input.click();}));
    }
    if(!term&&visibleCategories[active].name==="Performance"){
      const info=deviceInfo(),label=document.createElement("p");label.textContent=info.description+" Recommended preset: "+info.tier+" (estimate).";const b=document.createElement("button");b.textContent="Use recommendation";b.onclick=()=>{draft=validate({...draft,...presets[info.tier],lowMemory:info.tier==="Low"});render();};content.append(label,b);
    }
    if(!term&&visibleCategories[active].name==="Accessibility"){
      const accessible=document.createElement("button");accessible.textContent="Accessibility preset";accessible.onclick=()=>{draft=validate({...draft,reducedMotion:true,flashReduction:true,visualSound:true,highContrast:true,textScale:125});render();};content.append(accessible);
    }
    if(!term&&visibleCategories[active].name==="Camera"){
      const previewBox=document.createElement("div");previewBox.className="camera-preview";
      const previewMark=document.createElement("div");previewMark.className="camera-preview-mark";previewBox.append(previewMark);
      const label=document.createElement("p");label.textContent="Camera framing preview";
      const refresh=()=>{previewMark.style.width=(100/Math.tan(draft.fov*Math.PI/360)/Math.max(1,draft.cameraView==="third"?draft.cameraDistance:2))+"%";previewMark.style.height=previewMark.style.width;};refresh();content.oninput=refresh;content.append(label,previewBox);
    }
    if((!term&&visibleCategories[active].name==="Interface")||term.includes("cps")){
      const b=document.createElement("button");b.type="button";b.textContent="Open CPS test";const root=document.createElement("section");root.className="settings-cps-test";root.hidden=true;
      cpsPanel=mountActivities(root);b.onclick=()=>{if(root.hidden)cpsPanel?.open("cps");else cpsPanel?.close();};content.append(b,root);
    }
    if(!term&&active===1){
      const b=document.createElement("button");b.textContent="Preview sound";b.onclick=()=>preview(draft);content.append(b);
    }
  }
  let committed="";
  function canDiscard(){return JSON.stringify(draft)===committed||confirm("Discard unapplied settings changes?");}
  function open(page=false,category?:string){if(dialog.open||document.querySelector("dialog[open]"))return;draft=structuredClone(get());committed=JSON.stringify(draft);history=new History<Preferences>();lastDraft=structuredClone(draft);active=Math.max(0,visibleCategories.findIndex(c=>c.name===category));search.value="";status.textContent="";render();dialog.toggleAttribute("data-page",page===true);if(page)setMenuRevealOrigin(dialog);dialog.showModal();}
  dialog.addEventListener("close",()=>{if(dialog.hasAttribute("data-page")&&location.hash==="#/settings")window.history.replaceState(null,"",location.pathname+location.search);capture=undefined;cpsPanel?.close();cpsPanel=undefined;content.replaceChildren();});
  dialog.addEventListener("cancel",event=>{event.preventDefault();if(isMenuClosing(dialog))return;if(capture){capture=undefined;render();}else if(canDiscard())closeMenuPage(dialog);});
  search.oninput=render;
  function finishBinding(value:string){
    if(!capture)return;
    const next=changeBinding(draft.bindings,capture,value);
    if(!next){status.textContent="Unavailable or conflicting binding. Try another key.";return;}
    draft={...draft,bindings:next};status.textContent="Binding changed. Apply to save.";render();
  }
  dialog.addEventListener("keydown",event=>{
    if(!capture)return;event.preventDefault();event.stopPropagation();
    if(event.code==="Escape"){render();status.textContent="Capture cancelled.";return;}
    if(capture==="Break"||capture==="Place")return;
    finishBinding((capture==="Save"||capture==="Load")&&event.ctrlKey?"Ctrl+"+event.code:canonicalKey(event.code));
  },true);
  dialog.addEventListener("pointerdown",event=>{
    if(capture!=="Break"&&capture!=="Place")return;
    event.preventDefault();event.stopPropagation();finishBinding("Mouse"+event.button);
  },true);
  dialog.addEventListener("contextmenu",event=>{if(capture)event.preventDefault();});

  dialog.querySelectorAll<HTMLButtonElement>("[data-action]").forEach(b=>b.onclick=()=>{
    switch(b.dataset.action){
      case "close":if(!isMenuClosing(dialog)&&canDiscard())closeMenuPage(dialog);break;
      case "undo":{const old=history.undo(draft);if(old){draft=old;lastDraft=structuredClone(draft);render();status.textContent="Unapplied change undone.";}break;}
      case "reset-category":
        if(visibleCategories[active].name==="PC Controls")draft.bindings={...keyDefaults};
        if(visibleCategories[active].name==="Toolkit"){draft.toolkitOrder=[...TOOL_IDS];draft.keyboardLayout=validateKeyboardLayout(null);}
        if(visibleCategories[active].name==="Mouse Trail")draft.trailOptions=validateTrailOptions(null);
        if(visibleCategories[active].name==="Texture Packs"){draft.cursorImage="";draft.blockAtlas="";}
        if(visibleCategories[active].name==="Custom HUD"){draft.hudProfiles=defaultProfiles();draft.hudActive=0;draft.hudDevices={portrait:-1,landscape:-1,tablet:-1};}
        if(visibleCategories[active].name==="Controller")draft.padBindings={...padDefaults};
        if(visibleCategories[active].name==="World")draft.worldPreferences=draft.worldPreferences.filter(v=>v.seed!==getSeed());
        if(visibleCategories[active].name==="Profiles")draft.settingsProfiles=[];
        if(visibleCategories[active].name==="Sensitivity"){draft.sensitivityProfiles=[];for(const key of ["sensitivity","horizontal","vertical","touchSensitivity","touchHorizontal","touchVertical","controllerSensitivity","controllerHorizontal","controllerVertical"] as const)draft[key]=defaults[key];}
        for(const f of visibleCategories[active].fields)Object.assign(draft,{[f.key]:defaults[f.key]});search.value="";render();status.textContent="Defaults restored. Apply to save.";break;
      case "reset-all":draft=structuredClone(defaults);render();status.textContent="Defaults restored. Apply to save.";break;
      case "apply":{const saved=apply(draft);committed=JSON.stringify(draft);if(saved)closeMenuPage(dialog);else status.textContent="Applied for this session. Browser storage is unavailable.";break;}
    }
  });
  return {open, close:()=>{if(dialog.open&&(isMenuClosing(dialog)||canDiscard()))closeMenuImmediately(dialog);}, isOpen:()=>dialog.open};
}
