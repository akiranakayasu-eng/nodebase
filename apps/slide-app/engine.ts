// Renderer side of the engine link: JSON lines to / from the app's main process (main-io.ts), which runs the Python engine (slidex.service).
// Nothing here knows the base's internals; it only uses the generic nodebaseIO channel.
import { useSyncExternalStore } from "react";

export interface SlideItem { index: number; time: number; thumb: string }
export interface CueItem { index: number; start: number; end: number; text: string }
export interface VideoInfo { width: number; height: number; fps: number; duration: number; subtitle_band: [number, number] | null }
export interface State {
  path: string | null; info: VideoInfo | null; roi: [number, number, number, number] | null;
  withSubs: boolean; sensitivity: number; running: boolean; stage: "idle" | "slides" | "subtitles"; ratio: number;
  slides: SlideItem[]; cues: CueItem[]; ocr: string; message: string; seek: number | null; exported: string[] | null; error: string | null;
}
const initial = (): State => ({ path: null, info: null, roi: null, withSubs: true, sensitivity: 0.012, running: false, stage: "idle", ratio: 0, slides: [], cues: [], ocr: "", message: "", seek: null, exported: null, error: null });
let state = initial(); const subs = new Set<() => void>(); let nextId = 1;
const set = (p: Partial<State>): void => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useEngine = (): State => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const getState = (): State => state;

type IO = { send(id: string, payload: unknown): void; on(id: string, cb: (p: unknown) => void): () => void };
const io = (): IO | undefined => (window as unknown as { nodebaseIO?: IO }).nodebaseIO;
const send = (req: Record<string, unknown>): number => { const id = nextId++; io()?.send("slide.engine", { id, ...req }); return id; };
let wired = false;
export function wire(): void {
  if (wired) return; wired = true;
  io()?.on("slide.engine", (raw) => {
    const e = raw as { event: string; [k: string]: unknown };
    if (e.event === "picked") { openVideo(e.path as string); return; }
    if (e.event === "progress") set({ stage: e.stage as State["stage"], ratio: e.ratio as number });
    else if (e.event === "slides") set({ slides: e.slides as SlideItem[] });
    else if (e.event === "cues") set({ cues: e.cues as CueItem[], ocr: e.ocr as string });
    else if (e.event === "error") set({ running: false, stage: "idle", error: e.message as string });
    else if (e.event === "done") {
      const r = e.result as Record<string, unknown> | undefined;
      if (r && "width" in r) set({ info: r as unknown as VideoInfo });
      else if (r && "files" in r) set({ exported: r.files as string[], message: `${r.out as string}` });
      else if (r && "slides" in r && Array.isArray(r.slides)) set({ slides: r.slides as SlideItem[], ...(Array.isArray(r.cues) ? { cues: r.cues as CueItem[] } : {}) });
      else set({ running: false, stage: "idle", ratio: 1 });
    }
  });
}
export const pickVideo = (): void => { send({ cmd: "pick-video" }); };
export function openVideo(path: string): void { set({ ...initial(), path, withSubs: state.withSubs, sensitivity: state.sensitivity }); send({ cmd: "info", path, auto_band: true }); }
export const setRoi = (roi: State["roi"]): void => set({ roi });
export const setWithSubs = (withSubs: boolean): void => set({ withSubs });
export const setSensitivity = (sensitivity: number): void => set({ sensitivity });
export const seekTo = (t: number): void => set({ seek: t });
export function detect(): void {
  if (!state.path) return;
  set({ running: true, stage: "slides", ratio: 0, slides: [], cues: [], exported: null, error: null });
  send({ cmd: "detect", path: state.path, roi: state.roi, subtitle_band: state.info?.subtitle_band ?? null, subtitles: state.withSubs, sensitivity: state.sensitivity });
}
export const cancel = (): void => { io()?.send("slide.engine", { cmd: "cancel" }); };
export const editSlides = (del: number[]): void => { send({ cmd: "edit", delete_slides: del }); };
export const addSlideAt = (t: number): void => { send({ cmd: "edit", add_slide_at: t }); };
export const editCue = (index: number, text: string): void => { send({ cmd: "edit", set_cue: { index, text } }); };
export const exportAll = (): void => { set({ exported: null }); send({ cmd: "export", out: "" }); };
/** What an export writes, for the button label and the list under it. */
export const exportFiles = (hasCues: boolean): string[] => ["slide_001.png …", "slides.csv", "slides.pdf", "slides.md", ...(hasCues ? ["subtitles.srt", "subtitles.csv", "subtitles.txt"] : [])];
