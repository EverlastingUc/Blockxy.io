import {categories, defaults, presets, presetName, validate, type Preferences, type Field} from "./preferences";

export function mountSettings(get:()=>Preferences, apply:(p:Preferences)=>boolean, preview:(p:Preferences)=>void) {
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
  const nav=dialog.querySelector("nav")!, content=dialog.querySelector(".settings-fields")!;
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
    const input=document.createElement(f.choices?"select":"input");input.id=label.htmlFor;
    if(input instanceof HTMLSelectElement){
      for(const c of f.choices??[])input.add(new Option(c,c));
      input.value=String(current);input.onchange=()=>updateField(f,input.value);div.append(input);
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
    }else{input.type="color";input.value=current;input.oninput=()=>updateField(f,input.value);div.append(input);}
    return div;
  }
  function render(){
    nav.replaceChildren();content.replaceChildren();
    categories.forEach((c,i)=>{
      const b=document.createElement("button");b.textContent=c.name;b.type="button";b.setAttribute("aria-pressed",String(i===active&&!search.value));
      b.onclick=()=>{active=i;search.value="";render();};nav.append(b);
    });
    const term=search.value.trim().toLowerCase();
    const fields=term?categories.flatMap(c=>c.fields).filter(f=>(f.label+" "+f.description).toLowerCase().includes(term)):categories[active].fields;
    if(!term&&active===0){
      const div=document.createElement("div");div.className="settings-row";
      const label=document.createElement("label");label.textContent="Graphics preset";label.htmlFor="graphics-preset";
      const select=document.createElement("select");select.id=label.htmlFor;
      for(const n of ["Low","Medium","High","Custom"])select.add(new Option(n,n));
      select.value=presetName(draft);select.onchange=()=>{if(select.value in presets){draft={...draft,...presets[select.value as keyof typeof presets]};render();}else select.value=presetName(draft);};
      div.append(label,select);content.append(div);
    }
    content.append(...fields.map(row));
    if(!fields.length)content.textContent="No matching settings.";
    if(!term&&active===1){
      const b=document.createElement("button");b.textContent="Preview sound";b.onclick=()=>preview(draft);content.append(b);
    }
  }
  function open(){draft={...get()};active=0;search.value="";status.textContent="";render();dialog.showModal();}
  search.oninput=render;
  dialog.querySelectorAll<HTMLButtonElement>("[data-action]").forEach(b=>b.onclick=()=>{
    switch(b.dataset.action){
      case "close":dialog.close();break;
      case "reset-category":for(const f of categories[active].fields)Object.assign(draft,{[f.key]:defaults[f.key]});search.value="";render();status.textContent="Defaults restored. Apply to save.";break;
      case "reset-all":draft={...defaults};render();status.textContent="Defaults restored. Apply to save.";break;
      case "apply":if(apply(draft))dialog.close();else status.textContent="Applied for this session. Browser storage is unavailable.";break;
    }
  });
  return {open, isOpen:()=>dialog.open};
}
