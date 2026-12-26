// The overlay layer over the shared camera picture: the app registers what to draw (a frame for the device's range, a grid, marks, labels, the hand skeleton, …) in picture coordinates (0..1 of the camera image, y down, NOT mirrored)
// and the base draws it over the picture, following the picture's mirror and turn and the frame's size. Each layer has its own On/Off and opacity, kept across restarts. The base knows nothing about the content.
export interface CameraView { /** show the picture as in a mirror (default on) */ mirror: boolean; /** turn the picture clockwise by this many degrees */ rotate: 0 | 90 | 180 | 270 }
export interface CameraMapper {
  /** image point (0..1, y down, not mirrored) -> pixel position in the overlay canvas */ pt(x: number, y: number): [number, number];
  /** length in image fractions of the picture's width -> pixels (the picture's scale; a circle of radius 0.1 of the width is `len(0.1)`) */ len(f: number): number;
  /** put the picture's transform on a 2-D context, so that `drawImage(video, -vw/2, -vh/2)` draws it fitted, mirrored and turned */ apply(g: CanvasRenderingContext2D): void; vw: number; vh: number; w: number; h: number;
}
export interface CameraOverlayDef {
  id: string; ja: string; en: string;
  /** Position among the layers; lower first (default 100). */ order?: number;
  /** Draw it. `g` is cleared and has the layer's opacity applied (globalAlpha); coordinates through `m`. Called about 20 times a second while the layer is on. Colours: read the theme (var(--nb-*)) through getComputedStyle. */
  draw(g: CanvasRenderingContext2D, m: CameraMapper): void;
}
interface Saved { view: CameraView; layers: Record<string, { on: boolean; opacity: number }> }
const KEY = "nodebase.sense.cameraOverlay";
const load = (): Saved => { try { const j = JSON.parse(typeof window === "undefined" ? "{}" : window.localStorage.getItem(KEY) ?? "{}"); const r = Number(j.view?.rotate); return { view: { mirror: j.view?.mirror !== false, rotate: r === 90 || r === 180 || r === 270 ? r : 0 }, layers: j.layers && typeof j.layers === "object" ? j.layers : {} }; } catch { return { view: { mirror: true, rotate: 0 }, layers: {} }; } };
let saved: Saved = load(), ver = 0; const subs = new Set<() => void>(); const defs = new Map<string, CameraOverlayDef>();
const emit = () => { ver++; subs.forEach((f) => f()); try { window.localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* ignore */ } };
export const subscribeCameraOverlay = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const cameraOverlayVersion = (): number => ver;
/** Add (or replace) an overlay layer. Returns a function that removes it. New layers start On at opacity 0.8 unless saved. */
export function registerCameraOverlay(def: CameraOverlayDef): () => void { defs.set(def.id, def); ver++; subs.forEach((f) => f()); return () => { if (defs.get(def.id) === def) { defs.delete(def.id); ver++; subs.forEach((f) => f()); } }; }
export const cameraOverlays = (): CameraOverlayDef[] => [...defs.values()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
export const overlayState = (id: string): { on: boolean; opacity: number } => ({ on: saved.layers[id]?.on ?? true, opacity: saved.layers[id]?.opacity ?? 0.8 });
export function setOverlayOn(id: string, on: boolean): void { saved.layers[id] = { ...overlayState(id), on }; emit(); }
export function setOverlayOpacity(id: string, opacity: number): void { saved.layers[id] = { ...overlayState(id), opacity: Math.min(1, Math.max(0, opacity)) }; emit(); }
export const cameraView = (): CameraView => saved.view;
export function setCameraView(v: Partial<CameraView>): void { saved = { ...saved, view: { ...saved.view, ...v } }; emit(); }
/** Test seam: forget everything saved and registered. */
export function resetCameraOverlays(): void { saved = { view: { mirror: true, rotate: 0 }, layers: {} }; defs.clear(); ver++; subs.forEach((f) => f()); }

/** The mapping from image fractions to the overlay canvas (w × h) for a picture vw × vh shown fitted inside it with `view`. */
export function cameraMapper(w: number, h: number, vw = 4, vh = 3, view: CameraView = cameraView()): CameraMapper {
  const r = (view.rotate * Math.PI) / 180, c = Math.round(Math.cos(r)), s = Math.round(Math.sin(r)), turned = view.rotate === 90 || view.rotate === 270;
  const k = Math.min(w / (turned ? vh : vw), h / (turned ? vw : vh)), mx = view.mirror ? -1 : 1;
  return { vw, vh, w, h, len: (f) => f * vw * k,
    pt(x, y) { const p = (x - 0.5) * vw * mx * k, q = (y - 0.5) * vh * k; return [p * c - q * s + w / 2, p * s + q * c + h / 2]; },
    apply(g) { g.translate(w / 2, h / 2); g.rotate(r); g.scale(mx * k, k); } };
}
/** Where a picture point (0..1, y down, not mirrored) is in the picture as shown (0..1 of the shown picture, after its mirror and turn). */
export function cameraShown(x: number, y: number, view: CameraView = cameraView()): [number, number] { return cameraMapper(1, 1, 1, 1, view).pt(x, y); }
/** Width ÷ height of the picture as shown. */
export const cameraAspect = (vw = 4, vh = 3, view: CameraView = cameraView()): number => (view.rotate === 90 || view.rotate === 270 ? vh / vw : vw / vh);
