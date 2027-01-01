import {parseBio,type BioNode} from "./profile-markdown.mjs";
export function renderBio(target:HTMLElement,source:string){
  const nodes=parseBio(source);
  if(nodes.every(n=>"text" in n)){target.textContent=nodes.map(n=>"text" in n?n.text:"").join("");return;}
  target.replaceChildren();
  function render(parent:HTMLElement,items:BioNode[]){
    for(const node of items){
      if("text" in node){const span=document.createElement("span");span.textContent=node.text;parent.append(span);}
      else {
        const el=document.createElement(node.tag==="strong-em"?"strong":node.tag);
        if(node.tag==="strong-em"){const em=document.createElement("em");render(em,node.children);el.append(em);}
        else render(el,node.children);
        parent.append(el);
      }
    }
  }
  render(target,nodes);
}
