import {actionLabels,bindingLabel,changeBinding,canonicalKey,keyDefaults,type Action} from "./input";
import {renderHudEditor} from "./hud-editor";
import {defaultProfiles} from "./hud-layout";
import {categories, defaults, presets, presetName, validate, type Preferences, type Field} from "./preferences";

export function mountSettings(get:()=>Preferences, apply:(p:Preferences)=>boolean, preview:(p:Preferences)=>void, worldActions: (root:HTMLElement)=>void) {
  const dialog=document.createElement("dialog");
  dialog.className="settings-dialog";
  dialog.setAttribute("aria-labelledby","settings-heading");
  dialog.innerHTML=`<header><h2 id="settings-heading">Settings</h2><button type="button" data-action="close" aria-label="Close settings">×</button></header>
  <input class="settings-search" type="search" aria-label="Search settings" placeholder="Search settings">
  <div class="settings-body"><nav aria-label="Settings categories"></nav><section class="settings-fields"></section></div>
  <p class="settings-status" role="status"></p>
  <footer><button data-action="reset-category">Reset category</button><button data-action="reset-all">Reset all</button><button data-action="close">Cancel</button><button data-action="apply">Apply</button></footer>`;
  document.querySelector("#game")!.append(dialog);
  let draft=get(), active=0;
  const mobile=matchMedia("(pointer: coarse)").matches;
  const visibleCategories=categories.filter(c=>c.name==="PC Controls"?!mobile:!["Mobile Controls","Custom HUD"].includes(c.name)||mobile);
  let capture:Action|undefined;
  const nav=dialog.querySelector("nav")!, content=dialog.querySelector<HTMLElement>(".settings-fields")!;
  const search=dialog.querySelector<HTMLInputElement>("input")!;
  const status=dialog.querySelector(".settings-status")!;
  function updateField(f:Field,value:unknown){
    draft=validate({...draft,[f.key]:value});
    status.textContent="";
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
      for(const c of f.choices??f.numbers?.map(String)??[])input.add(new Option(c==="0"&&f.key==="fpsLimit"?"Unlimited":c,c));
      input.value=String(current);input.onchange=()=>updateField(f,f.numbers?Number(input.value):input.value);div.append(input);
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
  function render(){
    capture=undefined;nav.replaceChildren();content.replaceChildren();
    visibleCategories.forEach((c,i)=>{
      const b=document.createElement("button");b.textContent=c.name;b.type="button";b.setAttribute("aria-pressed",String(i===active&&!search.value));
      b.onclick=()=>{active=i;search.value="";render();};nav.append(b);
    });
    const term=search.value.trim().toLowerCase();
    const fields=term?visibleCategories.flatMap(c=>c.fields).filter(f=>(f.label+" "+f.description).toLowerCase().includes(term)):visibleCategories[active].fields;
    if(!term&&active===0){
      const div=document.createElement("div");div.className="settings-row";
      const label=document.createElement("label");label.textContent="Graphics preset";label.htmlFor="graphics-preset";
      const select=document.createElement("select");select.id=label.htmlFor;
      for(const n of ["Low","Medium","High","Custom"])select.add(new Option(n,n));
      select.value=presetName(draft);select.onchange=()=>{if(select.value in presets){draft={...draft,...presets[select.value as keyof typeof presets]};render();}else select.value=presetName(draft);};
      div.append(label,select);content.append(div);
    }
    content.append(...fields.map(row));
    if(!fields.length&&term)content.textContent="No matching settings.";
    if(!term&&visibleCategories[active].name==="PC Controls"){
      for(const action of Object.keys(keyDefaults) as Action[]){
        const row=document.createElement("div");row.className="settings-row";
        const label=document.createElement("span");label.textContent=actionLabels[action];
        const b=document.createElement("button");b.textContent=bindingLabel(draft.bindings[action]);b.setAttribute("aria-label","Change "+actionLabels[action]);b.onclick=()=>{capture=action;b.textContent=action==="Break"||action==="Place"?"Click mouse button":"Press key";status.textContent="Press Escape to cancel capture.";};
        const reset=document.createElement("button");reset.textContent="Reset";reset.onclick=()=>{const next=changeBinding(draft.bindings,action,keyDefaults[action]);if(next){draft={...draft,bindings:next};render();}else status.textContent="Default binding is in use. Reset the category to restore all keys.";};
        row.append(label,b,reset);content.append(row);
      }
    }
    if(!term&&visibleCategories[active].name==="Custom HUD")renderHudEditor(content,draft.hudProfiles,draft.hudActive,(hudProfiles,hudActive)=>{draft={...draft,hudProfiles,hudActive};});
    if(!term&&visibleCategories[active].name==="Sensitivity"){
      const keys=["sensitivity","horizontal","vertical","touchSensitivity","touchHorizontal","touchVertical","controllerSensitivity","controllerHorizontal","controllerVertical"] as const;
      for(const [name,value] of [["Low",45],["Medium",80],["High",135]] as const){
        const b=document.createElement("button");b.textContent=name;b.onclick=()=>{draft=validate({...draft,sensitivity:value,touchSensitivity:value,horizontal:100,vertical:100,touchHorizontal:100,touchVertical:100,controllerSensitivity:value,controllerHorizontal:100,controllerVertical:100});status.textContent=name+" sensitivity selected. Apply to save.";};content.append(b);
      }
      const save=document.createElement("button");save.textContent="Save custom preset";save.onclick=()=>{if(draft.sensitivityProfiles.length>=8){status.textContent="Up to eight custom presets.";return;}const name=prompt("Preset name");if(!name?.trim())return;draft={...draft,sensitivityProfiles:[...draft.sensitivityProfiles,{name:name.trim().slice(0,30),values:keys.map(k=>draft[k])}]};render();};content.append(save);
      draft.sensitivityProfiles.forEach((p,i)=>{const r=document.createElement("div");r.className="settings-row";const name=document.createElement("span");name.textContent=p.name;
        const load=document.createElement("button");load.textContent="Use";load.onclick=()=>{draft=validate({...draft,...Object.fromEntries(keys.map((k,j)=>[k,p.values[j]]))});status.textContent="Preset selected. Apply to save.";};
        const rename=document.createElement("button");rename.textContent="Rename";rename.onclick=()=>{const n=prompt("Preset name",p.name);if(n?.trim()){p.name=n.trim().slice(0,30);render();}};
        const remove=document.createElement("button");remove.textContent="Delete";remove.onclick=()=>{draft.sensitivityProfiles.splice(i,1);render();};r.append(name,load,rename,remove);content.append(r);
      });
      const area=document.createElement("div");area.className="sensitivity-test";area.tabIndex=0;area.textContent="Drag to test sensitivity";let x=0,y=0,px=0,py=0;area.onpointerdown=e=>{area.setPointerCapture(e.pointerId);px=e.clientX;py=e.clientY;};area.onpointermove=e=>{if(!area.hasPointerCapture(e.pointerId))return;const a=mobile?draft.touchSensitivity:draft.sensitivity;x+=(e.clientX-px)*a/80*(mobile?draft.touchHorizontal:draft.horizontal)/100;y+=(e.clientY-py)*a/80*(mobile?draft.touchVertical:draft.vertical)/100*(draft.invertY?-1:1);px=e.clientX;py=e.clientY;area.style.backgroundPosition=x+"px "+y+"px";};content.append(area);
    }
    if(!term&&visibleCategories[active].name==="World")worldActions(content);
    if(!term&&active===1){
      const b=document.createElement("button");b.textContent="Preview sound";b.onclick=()=>preview(draft);content.append(b);
    }
  }
  function open(){draft=structuredClone(get());active=0;search.value="";status.textContent="";render();dialog.showModal();}
  dialog.addEventListener("close",()=>{capture=undefined;content.replaceChildren();});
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
      case "close":dialog.close();break;
      case "reset-category":
        if(visibleCategories[active].name==="PC Controls")draft.bindings={...keyDefaults};
        if(visibleCategories[active].name==="Custom HUD"){draft.hudProfiles=defaultProfiles();draft.hudActive=0;}
        if(visibleCategories[active].name==="Sensitivity"){draft.sensitivityProfiles=[];for(const key of ["sensitivity","horizontal","vertical","touchSensitivity","touchHorizontal","touchVertical","controllerSensitivity","controllerHorizontal","controllerVertical"] as const)draft[key]=defaults[key];}
        for(const f of visibleCategories[active].fields)Object.assign(draft,{[f.key]:defaults[f.key]});search.value="";render();status.textContent="Defaults restored. Apply to save.";break;
      case "reset-all":draft=structuredClone(defaults);render();status.textContent="Defaults restored. Apply to save.";break;
      case "apply":if(apply(draft))dialog.close();else status.textContent="Applied for this session. Browser storage is unavailable.";break;
    }
  });
  return {open, isOpen:()=>dialog.open};
}
