import {describe,it,expect} from "vitest";
import {EMOJI_COUNT,searchEmoji,emojiGroups} from "./profile-emoji";
describe("Unicode emoji catalog",()=>{
  it("includes every qualified emoji and component from Unicode 15.1",()=>{
    expect(EMOJI_COUNT).toBe(3782);
    expect(new Set(searchEmoji().map(e=>e.emoji)).size).toBe(EMOJI_COUNT);
    expect(emojiGroups).toContain("Flags");
  });
  it("searches names, emoji and categories including sequences",()=>{
    expect(searchEmoji("flag india").some(e=>e.emoji==="🇮🇳")).toBe(true);
    expect(searchEmoji("thumbs up").some(e=>e.emoji==="👍🏽")).toBe(true);
    expect(searchEmoji("👨‍👩‍👧").length).toBeGreaterThan(0);
    expect(searchEmoji("","Animals & Nature").every(e=>e.group==="Animals & Nature")).toBe(true);
  });
});
