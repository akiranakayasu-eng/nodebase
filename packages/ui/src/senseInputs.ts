// Live inputs for any app: microphone (levels, bands, beat) and camera (motion). A small store that the sensing sources write and
// the nodes / the settings panel read. App-neutral: what an app does with the values is the app's plugin. The browser asks the person for permission
// when an input is switched on; nothing starts by itself and no picture or sound is ever stored or sent anywhere.
import { BeatDetector, bandsFromSpectrum, motionBetween } from "../../analysis/src";
import type { NodeTypeDef, Plugin, PortDef } from "../../core/src";

export const BANDS = 8;
export interface AudioInput { on: boolean; deviceId: string; /** 0.25..4, 1 = normal */ sensitivity: number; level: number; bands: number[]; low: number; mid: number; high: number; beat: boolean; bpm: number; error: string }
export interface CameraInput { on: boolean; deviceId: string; sensitivity: number; amount: number; x: number; y: number; grid: number[]; error: string }
export interface SenseState { audio: AudioInput; camera: CameraInput }

const key = (k: string) => `nodebase.sense.${k}`;
const saved = (k: string): { deviceId?: string; sensitivity?: number } => { try { return JSON.parse(window.localStorage.getItem(key(k)) ?? "{}"); } catch { return {}; } };
const persist = () => { try { window.localStorage.setItem(key("audio"), JSON.stringify({ deviceId: state.audio.deviceId, sensitivity: state.audio.sensitivity })); window.localStorage.setItem(key("camera"), JSON.stringify({ deviceId: state.camera.deviceId, sensitivity: state.camera.sensitivity })); } catch { /* ignore */ } };
const sa = typeof window === "undefined" ? {} : saved("audio"), sc = typeof window === "undefined" ? {} : saved("camera");
const state: SenseState = {
  audio: { on: false, deviceId: sa.deviceId ?? "", sensitivity: sa.sensitivity ?? 1, level: 0, bands: new Array(BANDS).fill(0), low: 0, mid: 0, high: 0, beat: false, bpm: 0, error: "" },
  camera: { on: false, deviceId: sc.deviceId ?? "", sensitivity: sc.sensitivity ?? 1, amount: 0, x: 0.5, y: 0.5, grid: new Array(16).fill(0), error: "" },
};
let ver = 0; const subs = new Set<() => void>(); const emit = () => { ver++; subs.forEach((f) => f()); };
export const senseState = (): SenseState => state;
export const senseVersion = (): number => ver;
export const subscribeSense = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function setSensitivity(kind: "audio" | "camera", v: number): void { state[kind].sensitivity = Math.max(0.25, Math.min(4, v)); persist(); beat.sensitivity = state.audio.sensitivity; emit(); }
export function setDevice(kind: "audio" | "camera", id: string): void { const was = state[kind].on; state[kind].deviceId = id; persist(); if (was) { void switchInput(kind, false).then(() => switchInput(kind, true)); } else emit(); }

const beat = new BeatDetector();
let audioStop: (() => void) | null = null, camStop: (() => void) | null = null; let video: HTMLVideoElement | null = null;
/** The camera's video element (for a preview picture), or null while the camera is off. */
export const cameraVideo = (): HTMLVideoElement | null => video;
const msg = (e: unknown) => (e instanceof Error ? e.name === "NotAllowedError" ? "Permission denied" : e.name === "NotFoundError" ? "No device found" : e.message : String(e));

/** Lists the inputs the browser offers (names show up once the person has allowed access). */
export async function listDevices(kind: "audio" | "camera"): Promise<{ id: string; label: string }[]> {
  try { const all = await navigator.mediaDevices.enumerateDevices(); return all.filter((d) => d.kind === (kind === "audio" ? "audioinput" : "videoinput")).map((d, i) => ({ id: d.deviceId, label: d.label || `${kind === "audio" ? "Microphone" : "Camera"} ${i + 1}` })); } catch { return []; }
}
/** Switch an input on or off. Turning on asks for the browser's permission; a refusal is shown as `error`, never thrown. */
export async function switchInput(kind: "audio" | "camera", on: boolean): Promise<void> {
  const s = state[kind];
  if (!on) { (kind === "audio" ? audioStop : camStop)?.(); if (kind === "audio") audioStop = null; else camStop = null; s.on = false; if (kind === "audio") Object.assign(state.audio, { level: 0, low: 0, mid: 0, high: 0, beat: false, bpm: 0, bands: new Array(BANDS).fill(0) }); else Object.assign(state.camera, { amount: 0, x: 0.5, y: 0.5, grid: new Array(16).fill(0) }); emit(); return; }
  if (s.on) return; s.error = "";
  try { if (kind === "audio") audioStop = await startAudio(); else camStop = await startCamera(); s.on = true; } catch (e) { s.error = msg(e); s.on = false; }
  emit();
}

async function startAudio(): Promise<() => void> {
  const a = state.audio; const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(a.deviceId ? { deviceId: { exact: a.deviceId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.5; ctx.createMediaStreamSource(stream).connect(an);
  const spec = new Float32Array(an.frequencyBinCount), mag = new Float32Array(an.frequencyBinCount), wave = new Float32Array(an.fftSize); beat.reset(); let pulse = 0;
  const tick = () => {
    an.getFloatFrequencyData(spec); an.getFloatTimeDomainData(wave); const g = a.sensitivity;
    for (let i = 0; i < spec.length; i++) mag[i] = Math.max(0, Math.min(1, ((spec[i] + 100) / 70) * g)); // -100 dB..-30 dB -> 0..1
    let rms = 0; for (let i = 0; i < wave.length; i++) rms += wave[i] * wave[i]; rms = Math.sqrt(rms / wave.length);
    const b = bandsFromSpectrum(mag, ctx.sampleRate, BANDS); const t = performance.now() / 1000; const hit = beat.push((b[0] + b[1] + b[2]) / 3, t); if (hit) pulse = t + 0.12;
    a.bands = b; a.level = Math.max(0, Math.min(1, Math.sqrt(rms) * 1.6 * g)); a.low = (b[0] + b[1]) / 2; a.mid = (b[2] + b[3] + b[4]) / 3; a.high = (b[5] + b[6] + b[7]) / 3; a.beat = t < pulse; a.bpm = beat.bpm; emit();
  };
  const timer = setInterval(tick, 33);
  return () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
}

async function startCamera(): Promise<() => void> {
  const c = state.camera; const stream = await navigator.mediaDevices.getUserMedia({ video: { ...(c.deviceId ? { deviceId: { exact: c.deviceId } } : {}), width: 320, height: 240 } });
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream; await v.play(); video = v;
  const W = 64, H = 48, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", { willReadFrequently: true })!; let prev: Uint8Array | null = null;
  const timer = setInterval(() => {
    g.drawImage(v, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; const grey = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) grey[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    const m = motionBetween(prev, grey, W, H, { gain: 4 * c.sensitivity }); prev = grey; Object.assign(c, { amount: m.amount, x: m.x, y: m.y, grid: m.grid }); emit();
  }, 66);
  return () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); v.srcObject = null; video = null; };
}

// ---- nodes (a plugin any app can switch on; the values are read when the engine ticks) ----
const bundle = (name: string): PortDef => ({ name, type: "bundle", default: Float32Array.of(0) });
const one = (v: number) => Float32Array.of(v);
const node = (type: string, outs: string[], pick: () => Record<string, number | number[]>, extra: Partial<NodeTypeDef> = {}): NodeTypeDef => ({ type, params: [], inputs: () => [], outputs: () => outs.map(bundle), timeDependent: true, ...extra,
  evaluate(c) { const v = pick(); for (const k of outs) { const x = v[k]; c.outputs[k] = Array.isArray(x) ? Float32Array.from(x) : one(Number(x ?? 0)); } } });
export const senseNodeTypes: NodeTypeDef[] = [
  node("sense.audio.level", ["level"], () => ({ level: state.audio.level }), { category: "Input/Audio", help: { summary: "How loud the microphone is (0..1). Switch the input on in the Inputs panel.", ports: { level: "0..1" } } }),
  node("sense.audio.bands", ["low", "mid", "high", "bands"], () => ({ low: state.audio.low, mid: state.audio.mid, high: state.audio.high, bands: state.audio.bands }), { category: "Input/Audio", help: { summary: "Low / mid / high levels and 8 band levels of the microphone (0..1).", ports: { bands: "8 values, low to high" } } }),
  node("sense.audio.beat", ["beat", "bpm"], () => ({ beat: state.audio.beat ? 1 : 0, bpm: state.audio.bpm }), { category: "Input/Audio", help: { summary: "1 for a short moment on every beat of the music; bpm is the estimated tempo (0 until it is known).", ports: { beat: "pulse 0/1", bpm: "beats per minute" } } }),
  node("sense.camera.motion", ["amount", "x", "y", "grid"], () => ({ amount: state.camera.amount, x: state.camera.x, y: state.camera.y, grid: state.camera.grid }), { category: "Input/Camera", help: { summary: "How much of the camera picture is moving (0..1), where the movement is (x, y 0..1) and a 4 x 4 grid of movement.", ports: { amount: "0..1", x: "0..1 left to right", y: "0..1 top to bottom", grid: "16 values" } } }),
];
export const sensePlugin: Plugin = { id: "sense", version: "0.1.0", name: "Live inputs", description: "Microphone (level, bands, beat) and camera (motion) as nodes.", register(host) { senseNodeTypes.forEach((n) => host.registerNodeType(n)); } };
