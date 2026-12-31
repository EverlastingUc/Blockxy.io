import {encodeHud,decodeHud,History,snap,overlaps,type TouchSensitivity} from "./hud-share";
import {controlStyle,hotbarGeometry,defaultLayout,hudActions,requiredHud,type HudAction,type HudProfile} from "./hud-layout";
export function renderHudEditor(root:HTMLElement,profiles:HudProfile[],active:number,change:(profiles:HudProfile[],active:number)=>void,sensitivity:()=>TouchSensitivity,applySensitivity:(p:TouchSensitivity)=>void){
  let selected:HudAction="joystick";
  let list=structuredClone(profiles);let index=active;
  const history=new History<{profiles:HudProfile[];index:number}>();
  let last={profiles:structuredClone(list),index};
  let grid=false,guides=true;
  let overlapNote=document.createElement("span");
  const snapshot=()=>({profiles:structuredClone(list),index});
  const toolbar=document.createElement("div"),stage=document.createElement("div"),editor=document.createElement("div");
  toolbar.className="hud-toolbar";stage.className="hud-preview";editor.className="hud-inspector";root.append(toolbar,stage,editor);
  const button=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;return b;};
  function commit(){
    const next=snapshot();if(JSON.stringify(next)!==JSON.stringify(last)){history.record(last);last=next;}
    change(structuredClone(list),index);
    toolbar.querySelector<HTMLButtonElement>("[data-history=undo]")!.disabled=!history.canUndo;
    toolbar.querySelector<HTMLButtonElement>("[data-history=redo]")!.disabled=!history.canRedo;
  }
  function restore(direction:"undo"|"redo"){
    const state=history[direction](snapshot());if(!state)return;list=state.profiles;index=state.index;last=snapshot();change(structuredClone(list),index);render();
  }
  const resize=new ResizeObserver(()=>drawStage());resize.observe(stage);
  const observer=new MutationObserver(()=>{if(!stage.isConnected){resize.disconnect();observer.disconnect();}});
  observer.observe(root,{childList:true});
  function drawStage(){
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    const boxes:{id:string;x:number;y:number;w:number;h:number}[]=[];
    for(const el of stage.querySelectorAll<HTMLElement>("[data-control]")){
      const id=el.dataset.control as HudAction,p=list[index].layout[id];
      if(id==="hotbar"){const g=hotbarGeometry(p,w,h,Math.min(w*.8,330),36);Object.assign(el.style,{left:g.x+"px",top:g.y+"px",width:g.w+"px",height:g.h+"px",borderRadius:"6px"});}
      else Object.assign(el.style,controlStyle(p,w,h));el.style.opacity=p.visible?String(p.opacity/100):".25";
      el.classList.toggle("selected",id===selected);
      if(p.visible)boxes.push({id,x:parseFloat(el.style.left),y:parseFloat(el.style.top),w:parseFloat(el.style.width),h:parseFloat(el.style.height)});
    }
    const collisions=overlaps(boxes);
    for(const el of stage.querySelectorAll<HTMLElement>("[data-control]"))el.classList.toggle("overlap",collisions.has(el.dataset.control!));
    overlapNote.textContent=collisions.size?collisions.size+" controls overlap":"No overlapping controls";
    stage.classList.toggle("snap-grid",grid);
    stage.style.setProperty("--guide-x",list[index].layout[selected].x*100+"%");
    stage.style.setProperty("--guide-y",list[index].layout[selected].y*100+"%");
    stage.classList.toggle("alignment-guides",guides);
  }
  function render(){
    toolbar.replaceChildren();stage.replaceChildren();editor.replaceChildren();
    const select=document.createElement("select");select.setAttribute("aria-label","HUD layout");list.forEach((p,i)=>select.add(new Option(p.name,String(i))));select.value=String(index);
    select.onchange=()=>{index=Number(select.value);commit();render();};
    const name=document.createElement("input");name.value=list[index].name;name.maxLength=30;name.setAttribute("aria-label","Layout name");name.onchange=()=>{list[index].name=name.value.trim()||"Layout";commit();render();};
    const duplicate=button("Duplicate",()=>{if(list.length>=8)return;list.push({name:list[index].name.slice(0,24)+" copy",layout:structuredClone(list[index].layout)});index=list.length-1;commit();render();});duplicate.disabled=list.length>=8;
    const remove=button("Delete layout",()=>{if(list.length<2||!confirm("Delete this HUD layout?"))return;list.splice(index,1);index=Math.min(index,list.length-1);commit();render();});remove.disabled=list.length<2;
    const undo=button("Undo",()=>restore("undo")),redo=button("Redo",()=>restore("redo"));undo.dataset.history="undo";redo.dataset.history="redo";undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;
    const gridButton=button("Snap grid",()=>{grid=!grid;gridButton.setAttribute("aria-pressed",String(grid));drawStage();});gridButton.setAttribute("aria-pressed",String(grid));
    const guideButton=button("Guides",()=>{guides=!guides;guideButton.setAttribute("aria-pressed",String(guides));drawStage();});guideButton.setAttribute("aria-pressed",String(guides));
    overlapNote=document.createElement("span");overlapNote.setAttribute("role","status");
    toolbar.append(undo,redo,gridButton,guideButton,overlapNote);
    const share=document.createElement("textarea");share.rows=2;share.placeholder="HUD share code";share.setAttribute("aria-label","HUD share code");share.maxLength=4096;
    const withSensitivity=document.createElement("input");withSensitivity.type="checkbox";const shareLabel=document.createElement("label");shareLabel.append(withSensitivity," Include / apply touch sensitivity");
    const status=document.createElement("span");status.setAttribute("role","status");
    const exportCode=()=>{share.value=encodeHud(list[index],withSensitivity.checked?sensitivity():undefined);};
    const loadCode=(code:string)=>{try{const result=decodeHud(code);list[index]=result.profile;if(withSensitivity.checked&&result.sensitivity)applySensitivity(result.sensitivity);commit();render();}catch{status.textContent="Invalid or unsupported HUD code.";}};
    toolbar.append(share,shareLabel,button("Generate code",exportCode),button("Copy code",()=>{exportCode();void navigator.clipboard?.writeText(share.value).then(()=>status.textContent="Copied").catch(()=>{share.select();status.textContent="Select and copy the code."});}),button("Apply code",()=>loadCode(share.value)),button("Export HUD",()=>{exportCode();const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([share.value],{type:"text/plain"}));a.download="blockxy.hud";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}),button("Import HUD",()=>{const file=document.createElement("input");file.type="file";file.accept=".hud,.txt";file.onchange=()=>{const f=file.files?.[0];if(f&&f.size<=4096)void f.text().then(loadCode).catch(()=>status.textContent="Could not read HUD file.");else status.textContent="HUD file is too large.";};file.click();}),status);
    toolbar.append(select,name,duplicate,remove,button("Right handed",()=>{list[index].layout=defaultLayout();commit();render();}),button("Left handed",()=>{list[index].layout=defaultLayout(true);commit();render();}));
    for(const id of Object.keys(hudActions) as HudAction[]){
      const el=button(hudActions[id],()=>{selected=id;drawStage();drawInspector();});el.dataset.control=id;el.className="hud-edit-control";
      let drag:number|undefined;let offsetX=0,offsetY=0;
      el.onpointerdown=e=>{selected=id;drawStage();drawInspector();if(list[index].layout[id].locked||drag!==undefined)return;const r=stage.getBoundingClientRect();offsetX=(e.clientX-r.left)/r.width-list[index].layout[id].x;offsetY=(e.clientY-r.top)/r.height-list[index].layout[id].y;drag=e.pointerId;el.setPointerCapture(e.pointerId);e.preventDefault();};
      el.onpointermove=e=>{if(drag!==e.pointerId)return;const r=stage.getBoundingClientRect(),p=list[index].layout[id];const others=Object.entries(list[index].layout).filter(([key,v])=>key!==id&&v.visible).map(([,v])=>v);p.x=snap((e.clientX-r.left)/r.width-offsetX,grid,guides?[.5,...others.map(v=>v.x)]:[]);p.y=snap((e.clientY-r.top)/r.height-offsetY,grid,guides?[.5,...others.map(v=>v.y)]:[]);drawStage();};
      el.onlostpointercapture=()=>{if(drag!==undefined){drag=undefined;commit();drawInspector();}};
      stage.append(el);
    }
    drawStage();drawInspector();
  }
  function drawInspector(){
    editor.replaceChildren();
    const control=list[index].layout[selected], title=document.createElement("strong");title.textContent=hudActions[selected];editor.append(title);
    for(const [key,label,min,max,step] of [["size","Size",32,150,1],["opacity","Opacity",20,100,1],["x","Horizontal position",0,1,.01],["y","Vertical position",0,1,.01]] as const){
      const l=document.createElement("label"),input=document.createElement("input"),output=document.createElement("output");
      l.textContent=label;input.type="range";input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(control[key]);input.disabled=control.locked&& (key==="x"||key==="y");output.value=input.value;
      input.oninput=()=>{control[key]=Number(input.value);output.value=input.value;drawStage();commit();};l.append(input,output);editor.append(l);
    }
    for(const [key,label] of [["visible","Visible"],["locked","Lock position"]] as const){
      const l=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.checked=control[key];input.disabled=key==="visible"&&requiredHud.has(selected);l.append(input,label);input.onchange=()=>{control[key]=input.checked;commit();drawStage();drawInspector();};editor.append(l);
    }
    editor.append(button("Reset button",()=>{list[index].layout[selected]=defaultLayout()[selected];commit();drawStage();drawInspector();}));
  }
  render();
}
