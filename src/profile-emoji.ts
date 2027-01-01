/** Modified Unicode 15.1 keyboard catalog: fully-qualified RGI emoji and standalone
 * components from emoji-test.txt. Copyright © 2023 Unicode, Inc.
 * See public/licenses/unicode-emoji.txt for redistribution terms. */
import raw from "./profile-emoji-data.json";
export const emojiGroups=Object.keys(raw);
export type EmojiEntry={emoji:string;name:string;group:string};
const entries=Object.entries(raw).flatMap(([group,values])=>values.map(([emoji,name])=>({emoji,name,group})));
export const EMOJI_COUNT=entries.length;
export const EMOJI_PAGE_SIZE=72;
export function searchEmoji(term="",group=""):EmojiEntry[]{
  const words=term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(e=>(!group||e.group===group)&&words.every(word=>(e.name+" "+e.emoji).toLowerCase().includes(word)));
}
