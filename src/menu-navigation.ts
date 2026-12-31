export type Direction = "up" | "down" | "left" | "right";
export type MenuCommand = {move?: Direction; confirm: boolean; back: boolean};
export type MenuPadConfig = {confirmButton: number; backButton: number; threshold: number; deadzone: number};
const directionButtons: readonly [number, Direction][] = [[12,"up"],[13,"down"],[14,"left"],[15,"right"]];

export class MenuPad {
  private confirmHeld = false;
  private backHeld = false;
  private held: Direction | undefined;
  private next = 0;
  private ready = false;

  reset() { this.confirmHeld = this.backHeld = this.ready = false; this.held = undefined; this.next = 0; }

  sample(pad: Pick<Gamepad,"buttons"|"axes"> | undefined, config: MenuPadConfig, now: number, enabled: boolean): MenuCommand {
    const pressed = (index: number) => {
      const button = pad?.buttons[index];
      return !!button && (button.value >= config.threshold || button.pressed && button.value === 0);
    };
    const confirm = pressed(config.confirmButton), back = pressed(config.backButton);
    const x = pad?.axes[0] ?? 0, y = pad?.axes[1] ?? 0;
    const threshold = Math.max(.38, Math.min(.8, config.deadzone + .15));
    const previousAxis = this.held === "left" || this.held === "right" ? Math.abs(x) : Math.abs(y);
    const stickActive = Math.max(Math.abs(x), Math.abs(y)) >= threshold ||
      this.held !== undefined && previousAxis >= threshold - .13;
    const dpad = directionButtons.find(([i]) => i !== config.confirmButton && i !== config.backButton && pressed(i))?.[1];
    const move = dpad ?? (stickActive ? Math.abs(x) > Math.abs(y) ? x < 0 ? "left" : "right" : y < 0 ? "up" : "down" : undefined);
    if (!pad || !enabled) { this.reset(); return {confirm:false,back:false}; }
    if (!this.ready) {
      this.ready = !confirm && !back && !move;
      return {confirm:false,back:false};
    }
    const result: MenuCommand = {confirm:confirm&&!this.confirmHeld,back:back&&!this.backHeld};
    this.confirmHeld=confirm; this.backHeld=back;
    if (move !== this.held) { this.held=move; this.next=now+320; result.move=move; }
    else if (move && now>=this.next) { this.next=now+145; result.move=move; }
    if (result.back) result.confirm=false;
    if (result.confirm||result.back) delete result.move;
    return result;
  }
}

export type FocusPoint = {x:number;y:number};
/** Choose the nearest forward item, with a preference for remaining in the current row/column. */
export function directionalIndex(points: readonly FocusPoint[], current: number, direction: Direction): number {
  if (!points.length) return -1;
  if (current < 0 || current >= points.length) return 0;
  const origin=points[current], horizontal=direction==="left"||direction==="right";
  const sign=direction==="left"||direction==="up"?-1:1;
  let best=current, score=Infinity;
  for (let i=0;i<points.length;i++) {
    if(i===current)continue;
    const dx=points[i].x-origin.x,dy=points[i].y-origin.y;
    const forward=(horizontal?dx:dy)*sign, cross=Math.abs(horizontal?dy:dx);
    if(forward<=1)continue;
    const weight=forward+cross*2.5+cross*cross/Math.max(1,forward);
    if(weight<score){score=weight;best=i;}
  }
  return best;
}

export function menuFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])"))
    .filter(el=>el.tabIndex>=0&&!el.closest("[hidden],[inert],[aria-hidden=true]")&&el.getClientRects().length>0);
}
export function moveMenuFocus(root:HTMLElement, direction:Direction):void {
  const items=menuFocusable(root);
  const current=items.indexOf(document.activeElement as HTMLElement), focused=items[current];
  if((direction==="left"||direction==="right")&&(focused instanceof HTMLSelectElement||focused instanceof HTMLInputElement&&focused.type==="range")){
    const step=direction==="right"?1:-1;
    if(focused instanceof HTMLSelectElement) focused.selectedIndex=Math.max(0,Math.min(focused.options.length-1,focused.selectedIndex+step));
    else if(step>0)focused.stepUp();else focused.stepDown();
    focused.dispatchEvent(new Event("input",{bubbles:true}));focused.dispatchEvent(new Event("change",{bubbles:true}));
    return;
  }
  const points=items.map(el=>{const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  items[directionalIndex(points,current,direction)]?.focus();
}
