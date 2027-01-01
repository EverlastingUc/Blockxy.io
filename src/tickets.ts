type Draft={id:string;subject:string;body:string;updated:number};
type Ticket={id:string;subject:string;category:string;status:string;updated:number;unread:boolean};
type Thread=Ticket&{messages:{sender:string;body:string;at:number}[]};
type StorageLike=Pick<Storage,"getItem"|"setItem">;
type Api=<T>(op:string,input?:object)=>Promise<T>;
const KEY="blockxy.ticket-drafts.v1";
export function mountTickets(root:HTMLElement,storage?:StorageLike,api?:Api){
  let revision=0;
  const node=(tag:string,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const button=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;return b;};
  function read():Draft[]{try{const data=JSON.parse(storage?.getItem(KEY)??"[]");return Array.isArray(data)?data.filter((d):d is Draft=>!!d&&typeof d.id==="string"&&typeof d.subject==="string"&&typeof d.body==="string"&&Number.isFinite(d.updated)).slice(0,30):[];}catch{return [];}}
  function write(drafts:Draft[]){try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(drafts));return true;}catch{return false;}}
  function open(){
    const rev=++revision;root.replaceChildren();root.className="ticket-panel";
    root.append(button("New ticket",()=>edit()),node("h3","My tickets"));
    const results=node("section","Loading…");root.append(results);
    if(api)void api<Ticket[]>("ticket-state").then(items=>{
      if(rev!==revision)return;results.replaceChildren();
      if(!items.length)results.append(node("p","No submitted tickets."));
      for(const t of items){const row=node("article");row.className="social-item";row.append(node("strong",(t.unread?"● ":"")+t.subject),node("small",t.category+" · "+t.status+" · "+new Date(t.updated).toLocaleString()),button("Open",()=>void thread(t.id)));results.append(row);}
    }).catch(()=>{if(rev===revision)results.textContent="Connect your local profile and social service to submit tickets.";});
    else results.textContent="Support service unavailable.";
    root.append(node("h3","Drafts"));const drafts=read();
    if(!drafts.length)root.append(node("p","No drafts."));
    for(const draft of drafts){const row=node("article");row.className="social-item";row.append(node("strong",draft.subject),node("small",new Date(draft.updated).toLocaleString()),button("Edit",()=>edit(draft)));root.append(row);}
  }
  async function thread(id:string){
    if(!api)return;const rev=++revision;root.replaceChildren();const status=node("p","Loading…");root.append(button("Back",open),status);
    try{
      await api("ticket-read",{id});const t=await api<Thread>("ticket-thread",{id});if(rev!==revision)return;status.textContent="";root.append(node("h3",t.subject),node("p",t.status+" · "+t.category));
      for(const m of t.messages){const row=node("article");row.className="social-item";row.append(node("strong",m.sender==="support"?"Support":"You"),node("small",new Date(m.at).toLocaleString()),node("p",m.body));root.append(row);}
      if(t.status!=="closed"){const body=document.createElement("textarea");body.maxLength=4000;body.placeholder="Reply";body.setAttribute("aria-label","Reply");let busy=false;const act=async(op:string,payload:object)=>{if(busy)return;busy=true;try{await api(op,payload);if(rev===revision)void thread(id);}catch(e){if(rev===revision)status.textContent=String(e);}finally{busy=false;}};root.append(body,button("Send reply",()=>void act("ticket-reply",{id,body:body.value})),button("Close ticket",()=>{if(confirm("Close this ticket?"))void act("ticket-close",{id});}));}
    }catch(e){if(rev===revision)status.textContent=String(e);}
  }
  function edit(draft?:Draft){
    const rev=++revision;root.replaceChildren();
    const subject=document.createElement("input"),body=document.createElement("textarea"),status=node("p"),category=document.createElement("select");
    for(const name of ["account","bug","report","purchase","other"]){const opt=document.createElement("option");opt.value=name;opt.textContent=name;category.append(opt);}
    subject.maxLength=120;subject.value=draft?.subject??"";body.maxLength=4000;body.rows=7;body.value=draft?.body??"";
    const a=node("label","Subject"),b=node("label","Description"),c=node("label","Category");a.append(subject);b.append(body);c.append(category);status.role="status";let busy=false;
    const valid=()=>{if(!subject.value.trim()||!body.value.trim()){status.textContent="Enter a subject and description.";return false;}return true;};
    root.append(c,a,b,button("Submit ticket",()=>{if(!api||busy||!valid())return;busy=true;void api<{id:string}>("ticket-create",{subject:subject.value,body:body.value,category:category.value}).then(t=>{if(draft)write(read().filter(d=>d.id!==draft.id));if(rev===revision)void thread(t.id);}).catch(e=>{if(rev===revision)status.textContent=String(e);}).finally(()=>{busy=false;});}),button("Save draft",()=>{
      if(!valid())return;const all=read();if(!draft&&all.length>=30){status.textContent="Draft limit reached.";return;}
      const item={id:draft?.id??crypto.randomUUID(),subject:subject.value.trim(),body:body.value.trim(),updated:Date.now()};
      if(write([item,...all.filter(d=>d.id!==item.id)]))open();else status.textContent="Could not save draft.";
    }),button("Back",open));
    if(draft)root.append(button("Delete draft",()=>{if(write(read().filter(d=>d.id!==draft.id)))open();else status.textContent="Could not delete draft."; }));root.append(status);
  }
  return {open,close(){revision++;}};
}
