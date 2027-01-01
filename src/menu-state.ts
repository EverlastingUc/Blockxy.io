import { normalizeSeed } from "./world/generation";
export type MenuSection = "play" | "profile" | "friends" | "ticket" | "clans" | "mail" | "notifications" | "activity" | "shop" | "message" | "public-profile" | "community" | "extensions" | "leaderboard";
export type MenuScreen = "home" | MenuSection | "launching" | "playing";

export class MenuState {
  screen:MenuScreen="home";
  private revision=0;
  open(section:MenuSection) { if(this.screen==="launching"||this.screen==="playing")return false; this.screen=section;this.revision++;return true; }
  close() { if(this.screen!=="launching"&&this.screen!=="playing"){this.screen="home";this.revision++;} }
  launch() { if(this.screen!=="play")return false;this.screen="launching";this.revision++;return true; }
  entered() {this.screen="playing";this.revision++;}
  failed() {this.screen="home";this.revision++;}
  ticket(){return this.revision;}
  isCurrent(ticket:number,screen:MenuScreen){return this.revision===ticket&&this.screen===screen;}
}

export const MENU_MEMORY_KEY="blockxy.menu.v1";
export type MenuMemory={lastCard:0|null;lastWorld:string};
export function validateMenuMemory(value:unknown):MenuMemory{
  const v=value&&typeof value==="object"?value as Record<string,unknown>:{};
  return {lastCard:v.lastCard===0?0:null,lastWorld:typeof v.lastWorld==="string"&&v.lastWorld.trim()&&v.lastWorld===normalizeSeed(v.lastWorld)?v.lastWorld:""};
}
export function readMenuMemory(storage:Pick<Storage,"getItem">):MenuMemory{
  try{const record=JSON.parse(storage.getItem(MENU_MEMORY_KEY)??"null");return validateMenuMemory(record?.version===1?record.memory:null);}catch{return validateMenuMemory(null);}
}
export function saveMenuMemory(storage:Pick<Storage,"setItem">,memory:MenuMemory):boolean{
  try{storage.setItem(MENU_MEMORY_KEY,JSON.stringify({version:1,memory:validateMenuMemory(memory)}));return true;}catch{return false;}
}
