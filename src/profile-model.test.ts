import {describe, expect, it} from "vitest";
import {insertBioEmoji, normalizeLanguages, normalizePresence, normalizeSocialLink, normalizeSocialLinks, usernameError} from "./profile-model";

describe("profile medium data rules", () => {
  it("accepts 3–15 letters, digits or underscores and rejects invalid names", () => {
    for (const name of ["abc", "a".repeat(15), "  Ever_1  "]) expect(usernameError(name)).toBeUndefined();
    for (const name of ["", "ab", "a".repeat(16), "A B", "A!B"]) expect(usernameError(name)).toBeDefined();
  });
  it("inserts emoji at selection and enforces 150 code points", () => {
    expect(insertBioEmoji("hello", "😀", 1, 4)).toEqual({value:"h😀o",caret:3});
    expect(insertBioEmoji("x".repeat(149),"😀")?.value).toBe("x".repeat(149)+"😀");
    expect(insertBioEmoji("x".repeat(150),"😀")).toBeUndefined();
  });
  it("deduplicates supported languages and excludes invisible/offline preferences", () => {
    expect(normalizeLanguages(["Hindi", "English", "Hindi", "invalid"])).toEqual(["English", "Hindi"]);
    expect(normalizeLanguages(undefined,"Marathi")).toEqual(["Marathi"]);
    expect(normalizePresence("dnd")).toBe("dnd");
    expect(normalizePresence("offline")).toBeUndefined();
    expect(normalizePresence("invisible")).toBeUndefined();
  });
  it("normalizes only supported HTTPS links", () => {
    expect(normalizeSocialLink("YouTube","https://www.youtube.com/@ever?x=y#test")).toBe("https://www.youtube.com/@ever");
    for (const link of ["javascript:alert(1)","http://youtube.com/@ever","https://youtube.com.evil.test/@ever","https://youtube.com@evil.test/@ever","https://ever@youtube.com/@ever","https://youtube.com/"])
      expect(normalizeSocialLink("YouTube",link)).toBeUndefined();
    expect(normalizeSocialLinks({Reddit:"https://www.reddit.com/user/ever/",Discord:"https://wrong.test/",Other:"https://wrong.test/"})).toEqual({Reddit:"https://www.reddit.com/user/ever/"});
  });
});
