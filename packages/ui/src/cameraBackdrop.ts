// What is behind the person in the camera's picture: as it is, blurred, or one plain colour. The person is found with MediaPipe's Selfie Segmenter (models/selfie_segmenter.tflite,
// Google, Apache-2.0) on this device. Only the picture that is shown changes: the hand and body detectors keep reading the camera's own picture. The choice belongs to the
// room, not to a file, so it is kept on this computer. App-neutral.
import { backdropColour } from "./theme";

export type BackdropMode = "none" | "blur" | "colour";
export interface CameraBackdrop { mode: BackdropMode; /** "#rrggbb" for "colour" */ colour: string; /** strength for "blur", as the blur's radius in thousandths of the picture's width */ blur: number }
export const BACKDROP_DEFAULT: CameraBackdrop = { mode: "none", colour: backdropColour, blur: 20 };
export const BLUR_MIN = 4, BLUR_MAX = 60;
const KEY = "nodebase.sense.cameraBackdrop";
/** Whatever was stored or given, as a usable setting. */
export function cleanBackdrop(v: unknown, base: CameraBackdrop = BACKDROP_DEFAULT): CameraBackdrop {
  const o = (v && typeof v === "object" ? v : {}) as Partial<CameraBackdrop>;
  return { mode: o.mode === "none" || o.mode === "blur" || o.mode === "colour" ? o.mode : base.mode, colour: typeof o.colour === "string" && /^#[0-9a-f]{6}$/i.test(o.colour) ? o.colour.toLowerCase() : base.colour,
    blur: typeof o.blur === "number" && Number.isFinite(o.blur) ? Math.min(BLUR_MAX, Math.max(BLUR_MIN, o.blur)) : base.blur };
}
let now: CameraBackdrop = (() => { try { return typeof window === "undefined" ? BACKDROP_DEFAULT : cleanBackdrop(JSON.parse(window.localStorage.getItem(KEY) ?? "null")); } catch { return BACKDROP_DEFAULT; } })();
const subs = new Set<() => void>();
export const cameraBackdrop = (): CameraBackdrop => now;
export function setCameraBackdrop(p: Partial<CameraBackdrop>): void { now = cleanBackdrop({ ...now, ...p }, now); try { window.localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* ignore */ } subs.forEach((f) => f()); }
export const subscribeCameraBackdrop = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** How much of a picture place is the person, 0..255, from the segmenter's confidence (0..1): sure places are whole, the edge is soft. `before` = the last picture's answer, mixed in so
 *  that the edge does not flicker. Design values (no source). */
export function personAlpha(conf: ArrayLike<number>, before: Uint8ClampedArray | null, keep = 0.4): Uint8ClampedArray {
  const out = new Uint8ClampedArray(conf.length), mix = before && before.length === conf.length ? keep : 0;
  for (let i = 0; i < out.length; i++) { const u = Math.min(1, Math.max(0, (conf[i] - 0.3) / 0.4)), a = 255 * u * u * (3 - 2 * u); out[i] = mix ? a + (before![i] - a) * mix : a; } return out;
}
type Ctx = OffscreenCanvasRenderingContext2D;
/** Puts the person in front of the backdrop. Keeps its canvases (one per picture size). Runs in the vision worker. */
export function createBackdropPainter(): (picture: ImageBitmap, conf: { data: Float32Array; width: number; height: number }, b: CameraBackdrop) => ImageBitmap {
  const make = (w: number, h: number): Ctx => new OffscreenCanvas(w, h).getContext("2d")!; const sized = (c: Ctx | null, w: number, h: number): Ctx => (c && c.canvas.width === w && c.canvas.height === h ? c : make(w, h));
  let mask: Ctx | null = null, person: Ctx | null = null, small: Ctx | null = null, out: Ctx | null = null, alpha: Uint8ClampedArray | null = null;
  return (picture, conf, b) => {
    const W = picture.width, H = picture.height; alpha = personAlpha(conf.data, alpha);
    mask = sized(mask, conf.width, conf.height); const im = mask.createImageData(conf.width, conf.height); for (let i = 0; i < alpha.length; i++) im.data[i * 4 + 3] = alpha[i]; mask.putImageData(im, 0, 0);
    person = sized(person, W, H); person.globalCompositeOperation = "copy"; person.drawImage(picture, 0, 0); person.globalCompositeOperation = "destination-in"; person.imageSmoothingQuality = "high"; person.drawImage(mask.canvas, 0, 0, W, H);
    out = sized(out, W, H);
    if (b.mode === "colour") { out.fillStyle = b.colour; out.fillRect(0, 0, W, H); }
    else { // blurred at a quarter of the size (much less work, and it is blurred anyway); drawn a little over the edge, where a blur turns transparent
      const w = Math.max(1, W >> 2), h = Math.max(1, H >> 2), r = (b.blur / 1000) * w; small = sized(small, w, h); small.filter = `blur(${r.toFixed(2)}px)`; small.drawImage(picture, -2 * r, -2 * r, w + 4 * r, h + 4 * r); out.imageSmoothingQuality = "high"; out.drawImage(small.canvas, 0, 0, W, H); }
    out.drawImage(person.canvas, 0, 0); return (out.canvas as OffscreenCanvas).transferToImageBitmap();
  };
}
