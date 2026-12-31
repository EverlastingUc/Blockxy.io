/** Camera obstruction is applied immediately; unobstructed extension may ease out. */
export function followDistance(current:number,target:number,limit:number,dt:number,smoothing:number){
  const desired=Math.max(0,Math.min(target,limit));
  if(current>limit)return Math.max(0,limit);
  if(smoothing<=0)return desired;
  return Math.min(limit,current+(desired-current)*(1-Math.exp(-Math.max(0,dt)*smoothing)));
}
export function recommendedTier(memory:number|undefined,cores:number|undefined,maxTexture:number):"Low"|"Medium"|"High"{
  if((memory!==undefined&&memory<=4)||(cores!==undefined&&cores<=4)||maxTexture<4096)return "Low";
  if((memory??0)>=8&&(cores??0)>=8&&maxTexture>=8192)return "High";
  return "Medium";
}
