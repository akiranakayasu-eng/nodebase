// A picture view (hand-drawn SVG) that zooms and pans like Blender's 2D editors: one component for every flat picture of an app (a pose, a section, a plan).
// The app draws into `world` in its own units (e.g. a 200 × 220 box); the view fills its host, starts fitted to `bounds`, and the user zooms (wheel, + / −),
// pans (middle / right drag, left drag unless `leftButton: "select"`, two fingers), and Fits again with Home, "." or double-click, or the three handles in the corner.
// Nothing else on the panel moves (STAB1): the view is overlaid in the host's own box. Controller: attachViewport2D (ui-model). Generic: knows no app.
import { attachViewport2D, fitView2D, type Bounds2D, type View2D } from "../../ui-model/src/view3d";
import { domView2DHandles } from "./domViewport";

export interface DomPictureOptions {
  /** The whole picture, in the units the app draws in (read again at every Fit). */
  bounds: Bounds2D | (() => Bounds2D | null);
  leftButton?: "pan" | "select";
  /** Show the zoom / pan / Fit handles in the top right corner (default true). */
  handles?: boolean;
  minZoom?: number; maxZoom?: number; fitMargin?: number;
}
export interface DomPicture { svg: SVGSVGElement; /** Draw here (clear with `textContent = ""`; the svg itself carries the view). */ world: SVGGElement; fit(): void; view(): View2D; dispose(): void }
const NS = "http://www.w3.org/2000/svg";

export function domPictureView(host: HTMLElement, o: DomPictureOptions): DomPicture {
  const hs = host.style; hs.position = "relative"; hs.height = "100%"; hs.minHeight = "0"; hs.overflow = "hidden";   // fill the panel, as the canvas views do
  const svg = document.createElementNS(NS, "svg"), world = document.createElementNS(NS, "g");
  svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;"; svg.setAttribute("data-testid", "picture-view"); svg.appendChild(world); host.appendChild(svg);
  const bounds = () => (typeof o.bounds === "function" ? o.bounds() : o.bounds);
  let v: View2D = { x: 0, y: 0, zoom: 1 }, w = 0, h = 0, touched = false, ready = false;
  const apply = () => world.setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.zoom})`);
  const fitNow = () => { const b = bounds(); if (b && w > 0 && h > 0) { v = fitView2D(b, w, h, o.fitMargin ?? 0.06, o.minZoom ?? 0.05, o.maxZoom ?? 100); apply(); } };
  const ctl = attachViewport2D(svg as never, { get: () => v, set: (n) => { v = n; touched = true; apply(); }, size: () => ({ w, h }), bounds, minZoom: o.minZoom ?? 0.05, maxZoom: o.maxZoom ?? 100, fitMargin: o.fitMargin, leftButton: o.leftButton });
  const fit = () => { ctl.fit(); touched = false; };
  const measure = () => { const r = host.getBoundingClientRect(); const nw = Math.floor(r.width), nh = Math.floor(r.height); if (nw === w && nh === h) return; w = nw; h = nh; if (!ready && w > 0 && h > 0) { ready = true; fitNow(); } else if (!touched) fitNow(); };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null; ro?.observe(host); measure();
  const hd = o.handles === false ? null : domView2DHandles({ zoom: (f) => ctl.zoom(1 / f), pan: (dx, dy) => ctl.pan(dx, dy), fit }, { corner: true });
  if (hd) host.appendChild(hd.el);
  return { svg, world, fit, view: () => v, dispose() { ro?.disconnect(); ctl.dispose(); hd?.dispose(); svg.remove(); hd?.el.remove(); } };
}
