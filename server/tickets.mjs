import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max)fail("Invalid ticket text.");return v.trim();};
const statuses=["open","replied","closed"];
const categories=["account","bug","report","purchase","other"];
const summary=t=>({id:t.id,subject:t.subject,category:t.category,status:t.status,created:t.created,updated:t.updated,unread:t.unread});
export function ticketAction({db,mutate,me,op,input,now}){
  const tickets=db.tickets??[];
  if(op==="ticket-state")return tickets.filter(t=>t.owner===me.id).map(summary).sort((a,b)=>b.updated-a.updated);
  if(op==="ticket-thread"){const t=tickets.find(t=>t.id===input.id&&t.owner===me.id);if(!t)fail("Ticket unavailable.",404);return {...summary(t),messages:t.messages};}
  return mutate(d=>{
    d.tickets??=[];
    if(op==="ticket-create"){
      if(!categories.includes(input.category))fail("Invalid category.");
      if(d.tickets.filter(t=>t.owner===me.id).length>=30||d.tickets.length>=1000)fail("Ticket limit reached.",409);
      const t={id:randomUUID(),owner:me.id,subject:text(input.subject,120),category:input.category,status:"open",created:now(),updated:now(),unread:false,messages:[{id:randomUUID(),sender:"player",body:text(input.body,4000),at:now()}]};
      d.tickets.push(t);return {id:t.id};
    }
    const t=d.tickets.find(t=>t.id===input.id&&t.owner===me.id);if(!t)fail("Ticket unavailable.",404);
    if(op==="ticket-read")t.unread=false;
    else if(op==="ticket-reply"){if(t.status==="closed")fail("Ticket closed.",409);if(t.messages.length>=100)fail("Ticket message limit reached.",409);t.messages.push({id:randomUUID(),sender:"player",body:text(input.body,4000),at:now()});t.status="open";t.updated=now();}
    else if(op==="ticket-close"){t.status="closed";t.updated=now();}
    else fail("Unknown ticket action.",404);
    return {ok:true};
  });
}
export function ticketAdmin({db,mutate,op,input,now}){
  if(op==="ticket-admin-list")return (db.tickets??[]).map(t=>({...summary(t),owner:t.owner,assignedTo:t.assignedTo??""})).sort((a,b)=>b.updated-a.updated);
  if(op==="ticket-admin-thread"){const t=(db.tickets??[]).find(t=>t.id===input.id);if(!t)fail("Ticket unavailable.",404);return t;}
  return mutate(d=>{
    const t=(d.tickets??[]).find(t=>t.id===input.id);if(!t)fail("Ticket unavailable.",404);
    if(op==="ticket-admin-reply"){
      if(t.status==="closed"||t.messages.length>=100)fail("Ticket closed or full.",409);
      t.messages.push({id:randomUUID(),sender:"support",body:text(input.body,4000),at:now()});t.status="replied";t.unread=true;
    }else if(op==="ticket-admin-status"){if(!statuses.includes(input.status))fail("Invalid status.");t.status=input.status;t.unread=true;}
    else if(op==="ticket-admin-assign"){if(input.target!==""&&!d.users.some(u=>u.id===input.target))fail("Unknown assignee.",404);t.assignedTo=input.target;}
    else fail("Unknown ticket action.",404);
    t.updated=now();return {ok:true};
  });
}
