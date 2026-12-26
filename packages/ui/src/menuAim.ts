// Moving from a menu to its open sub-menu: the pointer usually travels at a slant and crosses other rows on the way. Those rows must not
// take the sub-menu away while the pointer is heading for it. Technique and the 300 ms wait: jQuery-menu-aim (Ben Kamens, MIT,
// https://github.com/kamens/jQuery-menu-aim), written anew here; TOLERANCE (about one row) is a design value.
// メニューから開いているサブメニューへ斜めに動かすとき、途中の行がサブメニューを切り替えないようにする。
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

export interface AimPoint { x: number; y: number }
export interface AimRect { left: number; right: number; top: number; bottom: number }
export const AIM_DELAY = 300, AIM_TOLERANCE = 24;
const TRACKED = 3;

/** True when going from `prev` to `now` heads for the box `sub`: `now` lies in the triangle from `prev` to the two corners of the side of
 *  the box that faces `prev`. Standing still, moving straight up or down, or moving away is not heading for it. */
export function headingFor(prev: AimPoint, now: AimPoint, sub: AimRect, tolerance = AIM_TOLERANCE): boolean {
  const side = prev.x > (sub.left + sub.right) / 2 ? sub.right : sub.left, reach = side - prev.x, dx = now.x - prev.x;
  if (!reach || !dx || Math.sign(reach) !== Math.sign(dx)) return false;
  const t = dx / reach; if (t > 1) return now.y >= sub.top - tolerance && now.y <= sub.bottom + tolerance;
  const lo = prev.y + (sub.top - tolerance - prev.y) * t, hi = prev.y + (sub.bottom + tolerance - prev.y) * t;
  return now.y >= Math.min(lo, hi) && now.y <= Math.max(lo, hi);
}

/** For a menu with sub-menus. Spread `menu` on the menu's box; from a row's onPointerEnter call `enter` with what that row does to the
 *  sub-menu, and `cancel` from the row's onPointerLeave and from a press. `enter` runs the change at once, unless a sub-menu (`sub`) is
 *  open and the pointer is heading for it; then it waits, and runs only if the pointer stops or turns away while still on that row. */
export function useMenuAim() {
  const at = useRef<AimPoint[]>([]), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => { clearTimeout(timer.current); timer.current = undefined; };
  const track = (e: ReactPointerEvent) => { at.current.push({ x: e.clientX, y: e.clientY }); if (at.current.length > TRACKED) at.current.shift(); };
  const menu = { onPointerMove: track, onPointerLeave: () => { at.current = []; } };
  const enter = (e: ReactPointerEvent, sub: () => Element | null | undefined, change: () => void) => {
    cancel(); if (e.pointerType === "touch") return change();
    track(e); let seen: AimPoint | undefined;
    const decide = () => { timer.current = undefined; const box = sub()?.getBoundingClientRect(), now = at.current[at.current.length - 1], from = at.current.slice(0, -1);   // from the last step or from two steps back: a quick start or a turn leaves only one good step
      const still = seen && now && now.x === seen.x && now.y === seen.y;
      if (!box || !now || still || !from.some((q) => headingFor(q, now, box))) return change();
      seen = now; timer.current = setTimeout(decide, AIM_DELAY); };
    decide(); };
  useEffect(() => cancel, []);
  return { menu, enter, cancel };
}
