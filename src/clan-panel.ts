import "./clan-panel.css";
type Api=<T>(op:string,input?:object)=>Promise<T>;
type User={id:string;name:string};
type Summary={id:string;name:string;tag:string;description:string;icon:string;joining:string;members:number;xp:number;level:number;wins:number;gathered:number;requested?:boolean};
type Role={id:string;name:string};
type Channel={id:string;name:string;view:string[];send:string[];writable:boolean;messages:{id:string;from:string;sender:User;body:string;at:number}[]};
type Clan=Summary&{rules:string;role:string;roles:Role[];roster:{user:User;role:string;roles:string[];contribution:number}[];channels:Channel[];requests:User[];invites:User[]};
type GameState={balance:number;ledger:{id:string;amount:number;reason:string;at:number}[];week:{id:number;ends:number;gathered:number;claimed:string[];missions:{id:string;label:string;goal:number;credits:number}[]};pass:{id:number;ends:number;xp:number;claimed:number[];tiers:{goal:number;credits:number}[]};stats:{gathered:number;wins:number;losses:number;draws:number};wars:{id:string;clans:string[];names:string[];status:string;created:number;expires:number;scores?:number[]}[];build:string;leaderboard:{id:string;name:string;tag:string;xp:number;wins:number;gathered:number}[]};
type State={clan:Clan|null;directory:Summary[];invitations:Summary[];leaderboard:Summary[];icons:string[]};
const glyphs:Record<string,string>={shield:"⬟",mountain:"▲",star:"★",tree:"♠",flame:"◆",wave:"≈"};
export function mountClans(root:HTMLElement,api:Api,connect:()=>void){
  let rev=0,tab="Overview",channelId="",ranking:"xp"|"wins"|"gathered"="xp",disposeBase:(()=>void)|undefined;
  const node=(tag:string,text="",className="")=>{const el=document.createElement(tag);el.textContent=text;el.className=className;return el;};
  const button=(label:string,onClick:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=onClick;return b;};
  const field=(label:string,value="",max=100,multi=false)=>{
    const wrap=node("label",label),input=document.createElement(multi?"textarea":"input");input.value=value;input.maxLength=max;wrap.append(input);return {wrap,input};
  };
  const select=(label:string,values:string[],value:string)=>{
    const wrap=node("label",label),input=document.createElement("select");for(const x of values){const opt=document.createElement("option");opt.value=x;opt.textContent=x;input.append(opt);}input.value=value;wrap.append(input);return {wrap,input};
  };
  async function open(){
    disposeBase?.();disposeBase=undefined;const ticket=++rev;root.replaceChildren();root.className="clan-panel";const status=node("p","Loading…","clan-status");status.role="status";root.append(status);
    let busy=false;
    const act=async(op:string,payload:object={})=>{if(busy||ticket!==rev)return;busy=true;try{await api(op,payload);if(ticket===rev)void open();}catch(e){if(ticket===rev)status.textContent=e instanceof Error?e.message:"Request failed.";}finally{busy=false;}};
    try{
      const state=await api<State>("clan-state");if(ticket!==rev)return;status.textContent="";
      const clan=state.clan,manager=clan&&["leader","co-leader"].includes(clan.role);
      const grid=node("div","","clan-grid"),rail=node("nav","","clan-rail"),main=node("section","","clan-main");root.append(grid);grid.append(rail,main);
      const tabs=clan?["Overview","Channels","Members","Settings","Leaderboard","Progression","Missions","Clan Pass","Bank","Clan Base","Wars"]:["Discover","Create","Invitations","Leaderboard"];
      if(!tabs.includes(tab))tab=tabs[0];
      for(const name of tabs){const b=button(name,()=>{tab=name;void open();});b.setAttribute("aria-pressed",String(name===tab));rail.append(b);}
      const card=(heading:string)=>{const el=node("article","","clan-card");el.append(node("h3",heading));main.append(el);return el;};
      const identity=(c?:Clan)=>{
        const box=card(c?"Clan settings":"Create clan"),name=field("Clan name",c?.name,32),tag=field("Clan tag (3 letters or numbers)",c?.tag,3),desc=field("Description",c?.description,300,true),join=select("Joining type",["open","request","invite"],c?.joining??"open");
        let icon=c?.icon??state.icons[0];const choose=node("div","","clan-icons");
        const sync=()=>{for(const el of choose.querySelectorAll("button"))el.setAttribute("aria-pressed",String(el.dataset.icon===icon));};
        for(const i of state.icons){const b=button(glyphs[i],()=>{icon=i;sync();});b.dataset.icon=i;b.title=i;b.setAttribute("aria-label",i);choose.append(b);}sync();
        const rules=field("Clan rules",c?.rules,2000,true);
        box.append(name.wrap,tag.wrap,desc.wrap,node("span","Clan picture"),choose,join.wrap);if(c)box.append(rules.wrap);
        box.append(button(c?"Save":"Create",()=>void act(c?"clan-update":"clan-create",{name:name.input.value,tag:tag.input.value,description:desc.input.value,icon,joining:join.input.value,rules:rules.input.value})));
      };
      const clanRow=(c:Summary,invited=false)=>{
        const box=card("["+c.tag+"] "+c.name);box.append(node("span",glyphs[c.icon]??"","clan-emblem"),node("p",c.description),node("small",c.members+" members · Level "+c.level+" · "+c.joining));
        if(!clan){if(invited||c.joining!=="invite")box.append(button(c.requested&&!invited?"Cancel request":invited?"Accept invitation":c.joining==="request"?"Request to join":"Join",()=>void act(c.requested&&!invited?"clan-cancel":"clan-join",{id:c.id})));if(invited)box.append(button("Decline",()=>void act("clan-cancel",{id:c.id})));}
      };
      if(tab==="Create"){identity();return;}
      if(tab==="Discover"||tab==="Invitations"){
        const list=tab==="Discover"?state.directory:state.invitations;
        const search=field("Search clan name or tag","",32);main.append(search.wrap);const results=node("div");main.append(results);
        function draw(){for(const el of Array.from(main.querySelectorAll(".clan-card")))el.remove();const filtered=list.filter(c=>(c.name+" "+c.tag).toLowerCase().includes(search.input.value.toLowerCase()));results.textContent=filtered.length?"":"No clans found.";for(const c of filtered)clanRow(c,tab==="Invitations");}
        search.input.oninput=draw;draw();return;
      }
      if(tab==="Leaderboard"){const box=card("Clan leaderboard"),sort=select("Rank by",["xp","wins","gathered"],ranking);sort.input.onchange=()=>{ranking=sort.input.value as typeof ranking;void open();};box.append(sort.wrap);const ranked=[...state.leaderboard].sort((a,b)=>b[ranking]-a[ranking]||a.name.localeCompare(b.name));for(const [i,c] of ranked.entries())box.append(node("p",(i+1)+". ["+c.tag+"] "+c.name+" · "+c[ranking]+(ranking==="xp"?" XP":ranking==="wins"?" wins":" resources")));if(!ranked.length)box.append(node("p","No clans yet."));return;}
      if(!clan)return;
      if(tab==="Overview"){
        const box=card("["+clan.tag+"] "+clan.name);box.append(node("span",glyphs[clan.icon]??"","clan-emblem"),node("p",clan.description),node("p","Level "+clan.level+" · "+clan.xp+" XP · "+clan.members+" / 50 members"),node("p","Your role: "+clan.role));
        const rules=card("Rules");rules.append(node("p",clan.rules||"No rules set."));
        box.append(button("Leave clan",()=>{if(confirm("Leave this clan? The final member removes the clan."))void act("clan-leave");}));return;
      }
      if(tab==="Clan Base"){
        const box=card("Clan Base");
        const module=await import("./clan-base");if(ticket!==rev)return;disposeBase=module.mountClanBase(box,api);return;
      }
      if(["Progression","Missions","Clan Pass","Bank","Wars"].includes(tab)){
        const game=await api<GameState>("clan-game-state");if(ticket!==rev)return;
        const progress=(value:number,max:number)=>{const meter=document.createElement("progress");meter.className="clan-progress-meter";meter.max=max;meter.value=Math.min(value,max);meter.setAttribute("aria-label",value+" of "+max);return meter;};
        if(tab==="Progression"){
          const box=card("Clan progression");box.append(node("p","Level "+clan.level+" · "+clan.xp+" XP"),node("p",game.stats.gathered+" resources gathered · "+game.stats.wins+" war wins"));
          const contrib=card("Member contribution");for(const m of [...clan.roster].sort((a,b)=>b.contribution-a.contribution))contrib.append(node("p",m.user.name+" · "+m.contribution+" XP"));return;
        }
        if(tab==="Missions"){
          const box=card("Weekly missions");box.append(node("small","Resets "+new Date(game.week.ends).toLocaleString()));
          for(const mission of game.week.missions){const row=card(mission.label);row.append(progress(game.week.gathered,mission.goal),node("p",Math.min(game.week.gathered,mission.goal)+" / "+mission.goal+" · "+mission.credits+" clan credits"));
            if(game.week.claimed.includes(mission.id))row.append(node("p","Claimed"));else if(manager&&game.week.gathered>=mission.goal)row.append(button("Claim",()=>void act("clan-mission-claim",{id:mission.id,period:game.week.id})));}return;
        }
        if(tab==="Clan Pass"){
          const box=card("Clan Pass");box.append(node("p",game.pass.xp+" season XP"),node("small","Season ends "+new Date(game.pass.ends).toLocaleString()));
          for(const [i,tier] of game.pass.tiers.entries()){const row=card("Tier "+(i+1));row.append(progress(game.pass.xp,tier.goal),node("p",tier.goal+" XP · "+tier.credits+" clan credits"));if(game.pass.claimed.includes(i))row.append(node("p","Claimed"));else if(manager&&game.pass.xp>=tier.goal)row.append(button("Claim",()=>void act("clan-pass-claim",{tier:i,period:game.pass.id})));}return;
        }
        if(tab==="Bank"){
          const box=card("Clan bank");box.append(node("p",game.balance+" clan credits","clan-amount"));
          if(manager){const setting=select("Who can build",["members","managers"],game.build);box.append(setting.wrap,button("Save permissions",()=>void act("clan-base-config",{build:setting.input.value})));}
          const log=card("Transactions"),list=node("div","","clan-ledger");for(const entry of game.ledger)list.append(node("p",(entry.amount>0?"+":"")+entry.amount+" · "+entry.reason+" · "+new Date(entry.at).toLocaleString()));if(!game.ledger.length)list.append(node("p","No transactions yet."));log.append(list);return;
        }
        if(tab==="Wars"){
          const record=card("War record");record.append(node("p",game.stats.wins+" wins · "+game.stats.losses+" losses · "+game.stats.draws+" draws"));
          if(manager){const available=state.directory.filter(c=>c.members>=2);const box=card("Challenge a clan");const picker=document.createElement("select");picker.setAttribute("aria-label","Opponent clan");for(const c of available){const opt=document.createElement("option");opt.value=c.id;opt.textContent="["+c.tag+"] "+c.name;picker.append(opt);}const send=button("Challenge",()=>void act("clan-war-challenge",{id:picker.value}));send.disabled=!available.length||clan.members<2;box.append(picker,send);if(clan.members<2)box.append(node("p","At least two clan members are required."));}
          for(const w of game.wars){const box=card(w.names.join(" vs "));box.append(node("p",w.status+(w.scores?" · "+w.scores.join(" : "):"")));if(w.status==="accepted")box.append(node("p","Awaiting a verified multiplayer match result."));if(w.status==="pending"&&manager){if(w.clans[1]===clan.id)box.append(button("Accept",()=>void act("clan-war-accept",{id:w.id})),button("Decline",()=>void act("clan-war-decline",{id:w.id})));else box.append(button("Cancel",()=>void act("clan-war-cancel",{id:w.id})));}}
          if(!game.wars.length)record.append(node("p","No clan wars yet."));return;
        }
      }
      if(tab==="Members"){
        if(manager){const box=card("Invite player"),query=field("Username or UID","",80);box.append(query.wrap,button("Invite",()=>{void (async()=>{try{const u=await api<User|null>("search",{query:query.input.value});if(!u)throw Error("Player unavailable.");await act("clan-invite",{target:u.id});}catch(e){status.textContent=String(e);}})();}));for(const r of clan.requests){box.append(node("p",r.name),button("Accept "+r.name,()=>void act("clan-accept",{target:r.id})),button("Decline "+r.name,()=>void act("clan-decline",{target:r.id})));}for(const i of clan.invites)box.append(node("p","Invited: "+i.name));}
        for(const m of clan.roster){const box=card(m.user.name);box.append(node("p",m.role+" · "+m.contribution+" XP"));if(manager&&m.role!=="leader"){if(clan.role==="leader"){box.append(button(m.role==="member"?"Promote to co-leader":"Demote to member",()=>void act("clan-member-role",{target:m.user.id,role:m.role==="member"?"co-leader":"member"})),button("Transfer leadership",()=>{if(confirm("Transfer leadership to "+m.user.name+"?"))void act("clan-transfer",{target:m.user.id});}));}box.append(button("Remove member",()=>{if(confirm("Remove "+m.user.name+"?"))void act("clan-kick",{target:m.user.id});}));for(const r of clan.roles)box.append(button((m.roles.includes(r.id)?"Remove ":"Assign ")+r.name,()=>void act("clan-role-assign",{target:m.user.id,id:r.id})));}else for(const r of clan.roles.filter(r=>m.roles.includes(r.id)))box.append(node("span",r.name));}return;
      }
      if(tab==="Settings"){
        if(!manager){card("Clan settings").append(node("p","Only leaders and co-leaders may change clan settings."));return;}
        identity(clan);const box=card("Custom roles"),name=field("Role name","",25);box.append(name.wrap,button("Create role",()=>void act("clan-role-create",{name:name.input.value})));for(const r of clan.roles)box.append(node("p",r.name),button("Delete "+r.name,()=>{if(confirm("Delete this role and its permissions?"))void act("clan-role-delete",{id:r.id});}));return;
      }
      if(tab==="Channels"){
        const bar=node("nav","","clan-channel-bar");main.append(bar);const active=clan.channels.find(ch=>ch.id===channelId)??clan.channels[0];
        for(const ch of clan.channels){const b=button("# "+ch.name,()=>{channelId=ch.id;void open();});b.setAttribute("aria-pressed",String(ch.id===active?.id));bar.append(b);}
        if(active){const box=card("# "+active.name);const log=node("div","","clan-log");log.role="log";for(const msg of active.messages){const row=node("article","","clan-message");row.append(node("strong",msg.sender.name),node("small",new Date(msg.at).toLocaleString()),node("p",msg.body));if(manager)row.append(button("Delete",()=>void act("clan-message-delete",{id:active.id,message:msg.id})));log.append(row);}if(!active.messages.length)log.append(node("p","No messages yet."));box.append(log);if(active.writable){const body=field("Message","",600,true);box.append(body.wrap,button("Send",()=>void act("clan-message",{id:active.id,body:body.input.value})));}box.append(button("Refresh",()=>void open()));}
        if(manager){
          const settings=(ch?:Channel)=>{const box=card(ch?"Edit channel":"Create channel"),name=field("Channel name",ch?.name,32);
            const perms=[{id:"member",name:"Members"},...clan.roles],checks=perms.map(r=>{const row=node("div","","clan-permission");row.append(node("span",r.name));const values=["view","send"].map(kind=>{const label=node("label",kind),check=document.createElement("input");check.type="checkbox";check.checked=ch?ch[kind as "view"|"send"].includes(r.id):r.id==="member";label.append(check);row.append(label);return check;});box.append(row);return {r,values};});
            const payload=()=>({id:ch?.id,name:name.input.value,view:checks.filter(x=>x.values[0].checked).map(x=>x.r.id),send:checks.filter(x=>x.values[1].checked).map(x=>x.r.id)});
            box.prepend(name.wrap);box.append(button("Save channel",()=>void act(ch?"clan-channel-update":"clan-channel-create",payload())));if(ch)box.append(button("Delete channel",()=>{if(confirm("Delete this channel and its messages?"))void act("clan-channel-delete",{id:ch.id});}));};
          if(active)settings(active);settings();
        }
      }
    }catch(e){if(ticket===rev){status.textContent=e instanceof Error?e.message:"Clan service unavailable.";root.append(button("Connect local profile",connect),button("Retry",()=>void open()));}}
  }
  return {open(){tab="Overview";void open();},close(){rev++;disposeBase?.();disposeBase=undefined;}};
}
