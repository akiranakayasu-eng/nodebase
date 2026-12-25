// One camera, many readers. Any part of an app that wants the picture of a camera (the Camera motion input, the hand camera, an app's own) asks here instead of calling
// getUserMedia itself: the first request opens the device, later requests for the same camera get their own copy of the tracks (same capture, no second open), and the
// device is closed when the last reader lets go. Opening the same camera twice with different settings made the first reader lose its picture (hand camera + Camera on at once).
export interface CameraLease { /** this reader's stream (its own tracks) */ stream: MediaStream; /** let go; the device closes when no reader is left */ release(): void }
interface Shared { base: Promise<MediaStream>; readers: number }
const pool = new Map<string, Shared>();
/** Picture quality of the shared camera: what the device is asked for (ideal size and frame rate), and (for the hand detector) whether to try the GPU. `standard` is the earlier fixed 640 × 480. */
export type CameraQuality = "low" | "standard" | "high";
export const QUALITY: Record<CameraQuality, { width: number; height: number; frameRate: number }> = { low: { width: 320, height: 240, frameRate: 15 }, standard: { width: 640, height: 480, frameRate: 30 }, high: { width: 1280, height: 720, frameRate: 30 } };
const QKEY = "nodebase.sense.cameraQuality";
let quality: CameraQuality = (() => { try { const v = typeof window === "undefined" ? "" : window.localStorage.getItem(QKEY); return v === "low" || v === "high" ? v : "standard"; } catch { return "standard"; } })();
export const cameraQuality = (): CameraQuality => quality;
/** Choose the quality. It applies to the next time the camera is opened; the Camera tab closes and reopens the running readers (so no reader keeps the old picture). */
export function setCameraQuality(q: CameraQuality): void { quality = q; try { window.localStorage.setItem(QKEY, q); } catch { /* ignore */ } }
const alive = (s: MediaStream) => s.getVideoTracks().some((t) => t.readyState === "live");

/** The cameras currently open (for tests and diagnostics): device id ("" = default) -> readers. */
export const openCameras = (): Record<string, number> => Object.fromEntries([...pool].map(([k, v]) => [k, v.readers]));

/** Get this reader's stream of a camera ("" = the browser's default). Rejects as getUserMedia does (permission refused, no device). */
export async function acquireCamera(deviceId = "", open: (c: MediaStreamConstraints) => Promise<MediaStream> = (c) => navigator.mediaDevices.getUserMedia(c)): Promise<CameraLease> {
  let sh = pool.get(deviceId);
  if (sh) { const old = sh; try { if (!alive(await old.base)) { if (pool.get(deviceId) === old) pool.delete(deviceId); sh = undefined; } } catch { if (pool.get(deviceId) === old) pool.delete(deviceId); sh = undefined; } }
  if (!sh) { const made: Shared = { base: open({ video: { width: { ideal: QUALITY[quality].width }, height: { ideal: QUALITY[quality].height }, frameRate: { ideal: QUALITY[quality].frameRate }, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) }, audio: false }), readers: 0 }; pool.set(deviceId, made); made.base.catch(() => { if (pool.get(deviceId) === made) pool.delete(deviceId); }); sh = made; }
  const mine = sh; mine.readers++;
  let base: MediaStream; try { base = await mine.base; } catch (e) { mine.readers--; throw e; }
  const stream = new MediaStream(base.getVideoTracks().map((t) => t.clone())); let done = false;
  return { stream, release() {
    if (done) return; done = true; stream.getTracks().forEach((t) => t.stop()); mine.readers--;
    if (mine.readers <= 0) { base.getTracks().forEach((t) => t.stop()); if (pool.get(deviceId) === mine) pool.delete(deviceId); }
  } };
}
