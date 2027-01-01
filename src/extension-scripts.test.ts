import {describe,it,expect} from "vitest";
import {parseScript,readScripts,saveScripts} from "./extension-scripts";
const script="// ==UserScript==\n// @name Test\n// @version 2.0\n// @match https://blockxy.io/*\n// @grant GM_getValue\n// @grant GM_setValue\n// ==/UserScript==\nalert(1);";
describe("userscript library",()=>{
  it("reads metadata without executing the code",()=>{const m=parseScript(script);expect(m.name).toBe("Test");expect(m.grant).toEqual(["GM_getValue","GM_setValue"]);expect(m.match).toEqual(["https://blockxy.io/*"]);});
  it("rejects invalid or oversized scripts",()=>{expect(()=>parseScript("alert(1)")).toThrow();expect(()=>parseScript(script+"x".repeat(64000))).toThrow();});
  it("persists bounded source records",()=>{let value="";const storage={getItem:()=>value,setItem:(_:string,v:string)=>{value=v;}};saveScripts(storage,[{id:"1",source:script,updated:1}]);expect(readScripts(storage)[0]?.source).toBe(script);});
});
