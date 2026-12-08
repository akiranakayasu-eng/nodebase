export interface Viewport { x: number; y: number; zoom: number }
export interface Point { x: number; y: number }
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** screen = world * zoom + (x, y) */
export const screenToWorld = (vp: Viewport, p: Point): Point => ({ x: (p.x - vp.x) / vp.zoom, y: (p.y - vp.y) / vp.zoom });
export const worldToScreen = (vp: Viewport, p: Point): Point => ({ x: p.x * vp.zoom + vp.x, y: p.y * vp.zoom + vp.y });

/** Mouse-wheel zoom around the cursor. delta > 0 zooms in (one wheel notch ≈ 1). */
export function zoomAt(vp: Viewport, screenPoint: Point, delta: number): Viewport {
  const zoom = clampZoom(vp.zoom * Math.pow(1.1, delta));
  const w = screenToWorld(vp, screenPoint);
  return { zoom, x: screenPoint.x - w.x * zoom, y: screenPoint.y - w.y * zoom };
}
/** Middle-button drag pan. */
export const pan = (vp: Viewport, dx: number, dy: number): Viewport => ({ ...vp, x: vp.x + dx, y: vp.y + dy });
