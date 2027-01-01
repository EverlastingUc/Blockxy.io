type Draft={id:string;subject:string;body:string;updated:number};
type StorageLike=Pick<Storage,"getItem"|"setItem">;
const KEY="blockxy.ticket-drafts.v1";

export function mountTickets(root:HTMLElement,storage?:StorageLike){
  const node=(tag:string,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const button=(label:string,fn:()=>void)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;return b;};
  function read():Draft[]{
    try{
      const data=JSON.parse(storage?.getItem(KEY)??"[]");
      return Array.isArray(data)?data.filter((d):d is Draft=>!!d&&typeof d.id==="string"&&typeof d.subject==="string"&&typeof d.body==="string"&&Number.isFinite(d.updated)).slice(0,30):[];
    }catch{return [];}
  }
  function write(drafts:Draft[]){try{if(!storage)return false;storage.setItem(KEY,JSON.stringify(drafts));return true;}catch{return false;}}
  function open(){
    root.replaceChildren();root.className="ticket-panel";
    root.append(node("p","Ticket drafts are stored on this device. Support submission is not connected yet."),button("New ticket draft",()=>edit()));
    const drafts=read();
    if(!drafts.length)root.append(node("p","No ticket drafts yet."));
    for(const draft of drafts){
      const row=node("article");row.className="ticket-row";
      row.append(node("strong",draft.subject),node("small",new Date(draft.updated).toLocaleString()),button("Edit",()=>edit(draft)));
      root.append(row);
    }
  }
  function edit(draft?:Draft){
    root.replaceChildren();
    const subject=document.createElement("input"),body=document.createElement("textarea"),status=node("p");
    subject.maxLength=120;subject.value=draft?.subject??"";body.maxLength=4000;body.rows=7;body.value=draft?.body??"";
    const a=node("label","Subject"),b=node("label","Description");a.append(subject);b.append(body);status.setAttribute("role","status");
    root.append(a,b,button("Save draft",()=>{
      if(!subject.value.trim()||!body.value.trim()){status.textContent="Enter a subject and description.";return;}
      const all=read();if(!draft&&all.length>=30){status.textContent="Draft limit reached.";return;}
      const item={id:draft?.id??crypto.randomUUID(),subject:subject.value.trim(),body:body.value.trim(),updated:Date.now()};
      if(write([item,...all.filter(d=>d.id!==item.id)]))open();else status.textContent="Could not save draft.";
    }),button("Back",open));
    if(draft)root.append(button("Delete draft",()=>{if(write(read().filter(d=>d.id!==draft.id)))open();else status.textContent="Could not delete draft.";}));
    root.append(status);subject.focus?.();
  }
  return {open};
}
