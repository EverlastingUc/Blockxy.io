export type GameEvent = {id:string;title:string;image:string;starts:string;ends:string;description:string;icon?:string};
/** Add actual published event artwork and dates here. */
export const gameEvents: readonly GameEvent[] = [];
export const gameUpdates: readonly {title:string;date:string;body:string}[] = [];
export const gameMissions: readonly {title:string;description:string}[] = [];
export function activeEvents(events:readonly GameEvent[],now=Date.now()){
  return events.filter(e=>Date.parse(e.starts)<=now&&now<Date.parse(e.ends));
}
export function calendarDays(year:number,month:number){
  const first=new Date(year,month,1).getDay(),count=new Date(year,month+1,0).getDate();
  return Array.from({length:Math.ceil((first+count)/7)*7},(_,i)=>i-first+1).map(d=>d>=1&&d<=count?d:null);
}
export function mountEventCarousel(){
  const slide=document.querySelector<HTMLElement>("#event-slide")!;
  const previous=document.querySelector<HTMLButtonElement>("#event-previous")!;
  const next=document.querySelector<HTMLButtonElement>("#event-next")!;
  const pause=document.querySelector<HTMLButtonElement>("#event-pause")!;
  let index=0,paused=false;
  function show(delta=0){
    const events=activeEvents(gameEvents);
    previous.hidden=next.hidden=pause.hidden=events.length<2;
    if(!events.length){if(slide.textContent!=="No active events")slide.textContent="No active events";return;}
    index=(index+delta+events.length)%events.length;
    const event=events[index],image=document.createElement("img"),label=document.createElement("strong");
    image.src=event.image;image.alt=event.title;label.textContent=event.title;
    slide.replaceChildren(image,label);
  }
  previous.addEventListener("click",()=>show(-1));next.addEventListener("click",()=>show(1));
  pause.addEventListener("click",()=>{paused=!paused;pause.textContent=paused?"▶":"Ⅱ";pause.setAttribute("aria-label",paused?"Resume event rotation":"Pause event rotation");});
  show();
  if(typeof window!=="undefined")window.setInterval(()=>{
    if(!paused&&!document.hidden&&!document.body.classList.contains("settings-reduced")&&!document.body.classList.contains("menu-static")&&!document.querySelector("#welcome")?.classList.contains("hidden"))show(1);
  },5000);
}

export function eventsOnDay(events:readonly GameEvent[],year:number,month:number,day:number){const start=new Date(year,month,day).getTime(),end=new Date(year,month,day+1).getTime();return events.filter(e=>Date.parse(e.starts)<end&&Date.parse(e.ends)>start);}
