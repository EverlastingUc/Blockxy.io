import {describe, expect, it, vi} from "vitest";
import {renderProfileLevel} from "./profile-level";
describe("profile level", () => {
  it("renders and clamps progress", () => {
    const number = {textContent:""};
    const setProperty = vi.fn();
    const setAttribute = vi.fn();
    const badge = {querySelector:()=>number,style:{setProperty},setAttribute,title:""};
    renderProfileLevel(badge as unknown as HTMLElement, 3, .5);
    expect(number.textContent).toBe("3");
    expect(setProperty).toHaveBeenCalledWith("--level-progress","50%");
    renderProfileLevel(badge as unknown as HTMLElement, 0, 2);
    expect(number.textContent).toBe("1");
    expect(setProperty).toHaveBeenLastCalledWith("--level-progress","100%");
  });
});
