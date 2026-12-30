// React hook: a host box whose `layer` child zooms and pans like Blender's 2D editors (wheel at the cursor, middle / right / Shift+left drag, Home = Fit, corner handles).
// For figures drawn in screen pixels (an SVG with a viewBox, a video under it). The layer is moved with a CSS transform, so nothing else on the panel moves (STAB1).
import { useEffect, useRef } from "react";
import { attachViewport2D, type View2D } from "../../ui-model/src/view3d";
import { domView2DHandles } from "./domViewport";

export function usePanZoom(o: { leftButton?: "pan" | "select"; handles?: boolean } = {}) {
  const host = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = host.current, l = layer.current; if (!h || !l) return;
    let v: View2D = { x: 0, y: 0, zoom: 1 };
    const apply = () => { l.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.zoom})`; };
    l.style.transformOrigin = "0 0";
    const ctl = attachViewport2D(h as never, { get: () => v, set: (n) => { v = n; apply(); }, size: () => { const r = h.getBoundingClientRect(); return { w: r.width, h: r.height }; }, home: () => ({ x: 0, y: 0, zoom: 1 }), minZoom: 0.5, maxZoom: 40, leftButton: o.leftButton ?? "select" });
    const hd = o.handles === false ? null : domView2DHandles({ zoom: (f) => ctl.zoom(1 / f), pan: (dx, dy) => ctl.pan(dx, dy), fit: () => ctl.fit() }, { corner: true });
    if (hd) h.appendChild(hd.el);
    return () => { ctl.dispose(); hd?.dispose(); hd?.el.remove(); };
  }, [o.leftButton, o.handles]);
  return { host, layer };
}
