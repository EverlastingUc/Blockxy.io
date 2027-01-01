import {describe,it,expect} from "vitest";
import {bioLength,bioValid,normalizeBio,parseBio,bioVisibleText} from "./profile-markdown.mjs";
describe("About me Markdown",()=>{
  it("counts only rendered characters and keeps formatting at the limit",()=>{
    const value="**"+"w".repeat(150)+"**";
    expect(bioLength("**w**")).toBe(1);
    expect(bioValid(value)).toBe(true);
    expect(normalizeBio(value)).toBe(value);
    expect(bioValid(value+"x")).toBe(false);
    expect(parseBio("**w**")).toEqual([{tag:"strong",children:[{text:"w"}]}]);
  });
  it("supports safe emphasis, strike, code, and escaped literals",()=>{
    expect(bioVisibleText("*hi* ~~no~~ `**` \\*")).toBe("hi no ** *");
    expect(bioLength("**😀**")).toBe(1);
    expect(bioVisibleText("**unfinished")).toBe("**unfinished");
  });
  it("treats HTML and unsupported syntax as literal text",()=>{
    const raw='<img src=x onerror=alert(1)>';
    expect(parseBio(raw)).toEqual([{text:raw}]);
    expect(bioValid("*".repeat(1201))).toBe(false);
  });
});
