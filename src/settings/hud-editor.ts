import {controlStyle,hotbarGeometry,defaultLayout,hudActions,requiredHud,type HudAction,type HudProfile} from "./hud-layout";
export function renderHudEditor(root:HTMLElement,profiles:HudProfile[],active:number,change:(profiles:HudProfile[],active:number)=>void){
  let selected:HudAction="joystick";
  const list=structuredClone(profiles);let index=active;
  const toolbar=document.createElement("div"),stage=document.createElement("div"),editor=document.createElement("div");
  toolbar.className="hud-toolbar";stage.className="hud-preview";editor.className="hud-inspector";root.append(toolbar,stage,editor);
  const button=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;return b;};
  function commit(){change(structuredClone(list),index);}
  const resize=new ResizeObserver(()=>drawStage());resize.observe(stage);
  const observer=new MutationObserver(()=>{if(!stage.isConnected){resize.disconnect();observer.disconnect();}});
  observer.observe(root,{childList:true});
  function drawStage(){
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    for(const el of stage.querySelectorAll<HTMLElement>("[data-control]")){
      const id=el.dataset.control as HudAction,p=list[index].layout[id];
      if(id==="hotbar"){const g=hotbarGeometry(p,w,h,Math.min(w*.8,330),36);Object.assign(el.style,{left:g.x+"px",top:g.y+"px",width:g.w+"px",height:g.h+"px",borderRadius:"6px"});}
      else Object.assign(el.style,controlStyle(p,w,h));el.style.opacity=p.visible?String(p.opacity/100):".25";
      el.classList.toggle("selected",id===selected);
    }
  }
  function render(){
    toolbar.replaceChildren();stage.replaceChildren();editor.replaceChildren();
    const select=document.createElement("select");select.setAttribute("aria-label","HUD layout");list.forEach((p,i)=>select.add(new Option(p.name,String(i))));select.value=String(index);
    select.onchange=()=>{index=Number(select.value);commit();render();};
    const name=document.createElement("input");name.value=list[index].name;name.maxLength=30;name.setAttribute("aria-label","Layout name");name.onchange=()=>{list[index].name=name.value.trim()||"Layout";commit();render();};
    const duplicate=button("Duplicate",()=>{if(list.length>=8)return;list.push({name:list[index].name.slice(0,24)+" copy",layout:structuredClone(list[index].layout)});index=list.length-1;commit();render();});duplicate.disabled=list.length>=8;
    const remove=button("Delete layout",()=>{if(list.length<2||!confirm("Delete this HUD layout?"))return;list.splice(index,1);index=Math.min(index,list.length-1);commit();render();});remove.disabled=list.length<2;
    toolbar.append(select,name,duplicate,remove,button("Right handed",()=>{list[index].layout=defaultLayout();commit();render();}),button("Left handed",()=>{list[index].layout=defaultLayout(true);commit();render();}));
    for(const id of Object.keys(hudActions) as HudAction[]){
      const el=button(hudActions[id],()=>{selected=id;drawStage();drawInspector();});el.dataset.control=id;el.className="hud-edit-control";
      let drag:number|undefined;
      el.onpointerdown=e=>{selected=id;drawStage();drawInspector();if(list[index].layout[id].locked)return;drag=e.pointerId;el.setPointerCapture(e.pointerId);e.preventDefault();};
      el.onpointermove=e=>{if(drag!==e.pointerId)return;const r=stage.getBoundingClientRect(),p=list[index].layout[id];p.x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));p.y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));drawStage();};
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
