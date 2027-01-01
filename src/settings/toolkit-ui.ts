export const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text="")=>{const e=document.createElement(tag);e.textContent=text;return e;};
export function btn(text:string,action:()=>void){const b=el("button",text);b.type="button";b.onclick=action;return b;}
export function field(label:string,input:HTMLElement){const l=el("label",label+" ");l.append(input);return l;}
export function choice(values:readonly string[],value:string){const s=el("select");for(const v of values)s.add(new Option(v,v));s.value=value;return s;}
export function control(type:string,value:string,min?:number,max?:number){const i=el("input");i.type=type;i.value=value;if(min!==undefined)i.min=String(min);if(max!==undefined)i.max=String(max);return i;}
export function download(blob:Blob,name:string){const a=el("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
export function movable(panel:HTMLElement,handle:HTMLElement){
 handle.classList.add("toolkit-drag-handle");let d:{id:number;x:number;y:number;left:number;top:number}|undefined;
 handle.onpointerdown=e=>{if(e.button!==0||e.target instanceof HTMLElement&&e.target.closest("button,input,select"))return;const r=panel.getBoundingClientRect();d={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};handle.setPointerCapture(e.pointerId);};
 handle.onpointermove=e=>{if(d?.id!==e.pointerId)return;panel.style.position="fixed";panel.style.margin="0";panel.style.left=Math.max(0,Math.min(innerWidth-60,d.left+e.clientX-d.x))+"px";panel.style.top=Math.max(0,Math.min(innerHeight-40,d.top+e.clientY-d.y))+"px";};
 handle.onpointerup=handle.onpointercancel=()=>{d=undefined;};
}
