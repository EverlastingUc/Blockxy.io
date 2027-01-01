export const ACTIVITY_KEY="blockxy.play-activity.v1";
type StorageLike=Pick<Storage,"getItem"|"setItem">;
export type PlayActivity={date:string;count:number};
export function dayKey(date:Date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
export function readActivity(storage?:Pick<Storage,"getItem">):Record<string,number>{
  const result:Record<string,number>={};
  try{
    const data=JSON.parse(storage?.getItem(ACTIVITY_KEY)??"null");
    if(!data||typeof data!=="object"||Array.isArray(data))return result;
    for(const [key,count] of Object.entries(data).sort().slice(-400)){
      if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isSafeInteger(count)&&Number(count)>0&&Number(count)<=100000)result[key]=Number(count);
    }
  }catch{/* invalid or unavailable storage */}
  return result;
}
export function recordPlay(storage:StorageLike,now=new Date(),mode?:string){
  const data=readActivity(storage),day=dayKey(now);
  if(mode){const modes=readModeActivity(storage);modes[mode]=Math.min(100000,(modes[mode]??0)+1);try{storage.setItem("blockxy.mode-activity.v1",JSON.stringify(modes));}catch{/* unavailable */}}
  data[day]=Math.min(100000,(data[day]??0)+1);
  try{storage.setItem(ACTIVITY_KEY,JSON.stringify(Object.fromEntries(Object.entries(data).sort().slice(-400))));}catch{/* storage unavailable */}
}
export function activityDays(data:Record<string,number>,now=new Date()):PlayActivity[]{
  const end=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const start=new Date(end);start.setDate(end.getDate()-364);start.setDate(start.getDate()-start.getDay());
  const result:PlayActivity[]=[];
  for(const day=new Date(start);day<=end;day.setDate(day.getDate()+1)){
    const date=dayKey(day);result.push({date,count:data[date]??0});
  }
  return result;
}
export function activityLevel(count:number){return count===0?0:count<=2?1:count<=5?2:count<=9?3:4;}

export function readModeActivity(storage?:Pick<Storage,"getItem">):Record<string,number>{try{const data=JSON.parse(storage?.getItem("blockxy.mode-activity.v1")??"{}");return Object.fromEntries(Object.entries(data).filter(([k,v])=>["Voxel world","Local room"].includes(k)&&Number.isSafeInteger(v)&&Number(v)>0).map(([k,v])=>[k,Number(v)]));}catch{return {};}}
