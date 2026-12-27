// Speaking to the vision worker (visionWorker.ts): which pictures go in, what comes back. One picture is on its way at a time; a camera faster than the detectors loses pictures instead of
// queueing them, so the hand is never shown later than it has to be. App-neutral.
import type { Landmark } from "../../analysis/src";
import type { CameraBackdrop } from "./cameraBackdrop";

export interface VisionStart { type: "start"; moduleUrl: string; wasmBase: string; modelUrl: string; bodyModelUrl?: string; personModelUrl?: string; hands: number; gpu: boolean }
export interface VisionAsk { type: "look"; id: number; /** ms, rising */ t: number; picture: ImageBitmap; body: boolean; backdrop: CameraBackdrop }
export type VisionAnswer = { type: "ready" } | { type: "failed"; detail: string } | { type: "trouble"; detail: string } | { type: "done"; id: number }
  | { type: "part"; part: "body" | "person"; state: "starting" | "running" | "no-model"; detail?: string }
  | { type: "hands"; id: number; ms: number; landmarks: Landmark[][]; world: Landmark[][]; sides: string[]; picture: ImageBitmap | null }
  | { type: "body"; id: number; landmarks: Landmark[] | null; world: Landmark[] | null };
export interface VisionWorkerLike { postMessage(m: VisionStart | VisionAsk, move?: Transferable[]): void; onmessage: ((e: { data: VisionAnswer }) => void) | null; onerror: ((e: unknown) => void) | null; terminate(): void }

/** Starts the worker and waits until the hand detector is loaded. Rejects when anything on the way fails (no worker, module, wasm or model): the caller then runs the detector in the page. */
export function startVision(make: () => VisionWorkerLike, s: Omit<VisionStart, "type">): Promise<VisionWorkerLike> {
  return new Promise((ok, no) => { let w: VisionWorkerLike; try { w = make(); } catch (e) { no(e); return; }
    const end = (e: unknown) => { w.onmessage = w.onerror = null; w.terminate(); no(e); }; w.onerror = (e) => end(new Error(String((e as ErrorEvent)?.message ?? e)));
    w.onmessage = (e) => { if (e.data.type === "ready") { w.onmessage = w.onerror = null; ok(w); } else if (e.data.type === "failed") end(new Error(e.data.detail)); }; w.postMessage({ type: "start", ...s }); });
}
interface FrameVideo { readyState: number; currentTime?: number; requestVideoFrameCallback?(cb: (now: number, m: { captureTime?: number }) => void): number; cancelVideoFrameCallback?(id: number): void }
/** Calls `cb` once for every new picture of the video, with the moment it was taken (ms, the page's clock). Uses the browser's own notice; while that is silent (a covered window draws
 *  nothing), a timer looks whether the video has gone on. */
export function onNewPicture(video: FrameVideo, cb: (taken: number) => void, clock: () => number = () => performance.now()): () => void {
  let id = 0, off = false, heard = -Infinity, seen = -1;
  const ask = () => { id = video.requestVideoFrameCallback?.((_, m) => { if (off) return; heard = clock(); seen = video.currentTime ?? -1; const c = m.captureTime, t = c !== undefined && c <= heard && heard - c < 500 ? c : heard; cb(t); ask(); }) ?? 0; }; ask();
  const timer = setInterval(() => { const t = video.currentTime ?? -1, n = clock(); if (n - heard < 200 || video.readyState < 2 || t === seen) return; seen = t; cb(n); }, 15);
  return () => { off = true; clearInterval(timer); video.cancelVideoFrameCallback?.(id); };
}
