import {calendarDays,eventsOnDay,gameEvents,gameUpdates,gameMissions} from "./menu-events";
export type Activity = "calendar"|"book"|"mission"|"wheel"|"battle-pass";
export const activityTitles:Record<Activity,string>={calendar:"Event calendar",book:"Legal documents",mission:"Missions",wheel:"Royale","battle-pass":"Battle Pass"};
export class ClickWindow{
  private clicks:number[]=[];
  record(now:number){this.count(now);if(this.clicks.length<1000)this.clicks.push(now);}
  count(now:number){while(this.clicks.length&&this.clicks[0]<=now-1000)this.clicks.shift();return this.clicks.length;}
  clear(){this.clicks=[];}
}
export class CpsSession{
  start:number|undefined;count=0;
  constructor(readonly seconds:number){}
  click(now:number){if(this.start===undefined)this.start=now;if(now-this.start>=this.seconds*1000)return false;this.count++;return true;}
  elapsed(now:number){return this.start===undefined?0:Math.min(this.seconds,Math.max(0,(now-this.start)/1000));}
  result(now:number){const elapsed=this.elapsed(now);return elapsed>=1?this.count/elapsed:0;}
}
export function mountActivities(root:HTMLElement){
  let timer:ReturnType<typeof setInterval>|undefined;
  function close(){if(timer!==undefined){clearInterval(timer);timer=undefined;}root.hidden=true;}
  const node=(tag:string,text="")=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const button=(label:string,action:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",action);return b;};
  function open(activity:Activity|"cps"){
    close();root.hidden=false;root.replaceChildren();
    if(activity==="cps"){
      const duration=document.createElement("select");duration.setAttribute("aria-label","Test duration");
      for(const sec of [1,5,10,15,30,60]){const opt=document.createElement("option");opt.value=String(sec);opt.textContent=sec+" second"+(sec===1?"":"s");duration.append(opt);}
      duration.value="10";
      let session=new CpsSession(10);
      const score=node("p","0 clicks · 0.00 CPS"),time=node("p","10.0 s remaining");score.className="cps-score";time.className="cps-time";
      const area=button("Click here to start",()=>{if(session.click(performance.now())){duration.disabled=true;area.textContent="Keep clicking";update();}});
      area.className="cps-area";
      function update(){const now=performance.now(),elapsed=session.elapsed(now);score.textContent=session.count+" clicks · "+session.result(now).toFixed(2)+" CPS";time.textContent=(session.seconds-elapsed).toFixed(1)+" s remaining";
        if(elapsed>=session.seconds){area.disabled=true;area.textContent="Test completed";duration.disabled=false;}}
      function reset(){session=new CpsSession(Number(duration.value));area.disabled=false;duration.disabled=false;area.textContent="Click here to start";update();}
      duration.addEventListener("change",reset);
      const label=node("label","Duration");label.append(duration);
      root.append(label,score,time,area,button("Reset",reset));timer=setInterval(update,100);
    }else if(activity==="calendar"){
      const today=new Date();let year=today.getFullYear(),month=today.getMonth(),selected=today.getDate();
      function draw(){root.replaceChildren();const header=node("div");header.className="calendar-header";
        header.append(button("‹",()=>{const d=new Date(year,month-1,1);year=d.getFullYear();month=d.getMonth();selected=1;draw();}),node("strong",new Date(year,month,1).toLocaleDateString(undefined,{month:"long",year:"numeric"})),button("›",()=>{const d=new Date(year,month+1,1);year=d.getFullYear();month=d.getMonth();selected=1;draw();}));
        const grid=node("div");grid.className="calendar-grid";for(const day of ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"])grid.append(node("strong",day));
        for(const day of calendarDays(year,month)){if(day===null){grid.append(node("span"));continue;}const events=eventsOnDay(gameEvents,year,month,day);const cell=button(String(day)+(events.length?" "+events.map(e=>e.icon??"◆").join(" "):""),()=>{selected=day;draw();});cell.setAttribute("aria-pressed",String(day===selected));cell.setAttribute("aria-label",new Date(year,month,day).toLocaleDateString()+": "+events.length+" events");if(day===today.getDate()&&month===today.getMonth()&&year===today.getFullYear())cell.className="calendar-today";grid.append(cell);}
        root.append(header,grid,button("Updates",()=>{
          root.replaceChildren(button("Back to calendar",draw),node("h3","Updates"));
          if(!gameUpdates.length)root.append(node("p","No official updates published yet."));
          else for(const update of gameUpdates)root.append(node("h3",update.title),node("small",update.date),node("p",update.body));
        }));
        root.append(node("h3",new Date(year,month,selected).toLocaleDateString(undefined,{dateStyle:"long"})));
        const events=eventsOnDay(gameEvents,year,month,selected);
        if(!events.length)root.append(node("p","No events scheduled for this day."));else for(const event of events)root.append(node("h3",(event.icon??"")+" "+event.title),node("p",event.description));
      }draw();
    }else if(activity==="book"){
      // Reserved for the legal documents; none have been published.
    }else if(activity==="mission"){
      if(!gameMissions.length)root.append(node("p","No active missions."));
      else for(const mission of gameMissions)root.append(node("h3",mission.title),node("p",mission.description));
    }else if(activity==="battle-pass"){
      root.append(node("p","No active season."));
    }else{
      const tabs=node("nav");tabs.className="social-tabs";const content=node("p");
      for(const name of ["Luck Royal","Gold Royal","Gem Royal"]){const b=button(name,()=>{for(const item of tabs.children)item.setAttribute("aria-pressed",String(item===b));content.textContent=name+" is not available yet.";});b.setAttribute("aria-pressed",String(name==="Luck Royal"));tabs.append(b);}
      content.textContent="Luck Royal is not available yet.";root.append(tabs,content);
    }
  }
  return {open,close};
}
