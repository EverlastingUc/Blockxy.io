export const FIRST_PLAY_KEY = "blockxy.first-play.v1";
type DateStorage = Pick<Storage,"getItem"|"setItem">;

function utcDate(value:number):string {
  return new Date(value).toISOString().slice(0,10);
}
function localDate(value:number):string {
  const date=new Date(value);
  return `${String(date.getFullYear()).padStart(4,"0")}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function validDate(value:unknown):value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(time)&&utcDate(time)===value;
}
export function readFirstPlay(storage:Pick<Storage,"getItem">):string|undefined{
  try{const value=storage.getItem(FIRST_PLAY_KEY);return validDate(value)?value:undefined;}
  catch{return undefined;}
}
/** Called only after a successful world entry. Earlier play history is not invented. */
export function recordFirstPlay(storage:DateStorage,now=Date.now()):string|undefined{
  const existing=readFirstPlay(storage);
  if(existing)return existing;
  try{const value=localDate(now);storage.setItem(FIRST_PLAY_KEY,value);return value;}
  catch{return undefined;}
}
export function nextGameDay(first:string,now=Date.now()):string|undefined{
  if(!validDate(first)||first>localDate(now))return undefined;
  const date=new Date(first+"T00:00:00Z"),today=localDate(now);
  let year=Math.max(new Date(now).getFullYear(),date.getUTCFullYear()+1);
  function anniversary(y:number){
    const month=date.getUTCMonth(),day=date.getUTCDate();
    const last=new Date(Date.UTC(y,month+1,0)).getUTCDate();
    return utcDate(Date.UTC(y,month,Math.min(day,last)));
  }
  if(anniversary(year)<today)year++;
  return anniversary(year);
}
