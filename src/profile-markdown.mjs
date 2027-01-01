// Safe inline Markdown subset. No HTML, links, external images or executable content.
export const BIO_LIMIT = 150;
export const BIO_SOURCE_LIMIT = 1200;
const markers = [["***","strong-em"],["___","strong-em"],["**","strong"],["__","strong"],["~~","s"],["*","em"],["_","em"],["`","code"]];
export function parseBio(source, depth=0) {
  const input=String(source).slice(0,BIO_SOURCE_LIMIT);
  const nodes=[];
  let plain="";
  const flush=()=>{if(plain){nodes.push({text:plain});plain="";}};
  for(let i=0;i<input.length;){
    if(input[i]==="\\" && /[\\*_~`]/.test(input[i+1]??"")){plain+=input[i+1];i+=2;continue;}
    let matched=false;
    if(depth<8)for(const [marker,tag] of markers){
      if(!input.startsWith(marker,i))continue;
      const start=i+marker.length;
      let end=input.indexOf(marker,start);
      while(end>=0 && input[end-1]==="\\")end=input.indexOf(marker,end+marker.length);
      if(end<=start || /^\s|\s$/.test(input.slice(start,end)))continue;
      flush();
      nodes.push({tag,children:tag==="code"?[{text:input.slice(start,end)}]:parseBio(input.slice(start,end),depth+1)});
      i=end+marker.length;matched=true;break;
    }
    if(!matched){plain+=input[i];i++;}
  }
  flush();return nodes;
}
export function bioVisibleText(source){const flatten=nodes=>nodes.map(n=>n.text??flatten(n.children)).join("");return flatten(parseBio(source));}
export function bioLength(source){return Array.from(bioVisibleText(source)).length;}
export function bioValid(source){return source.length<=BIO_SOURCE_LIMIT && bioLength(source)<=BIO_LIMIT;}
export function normalizeBio(source){
  const trimmed=source.trim();
  if(bioValid(trimmed))return trimmed;
  return Array.from(bioVisibleText(trimmed)).slice(0,BIO_LIMIT).join("").replace(/[\\*_~`]/g,"\\$&");
}
