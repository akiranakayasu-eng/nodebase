// Live inputs for any app: microphone (levels, bands, beat) and camera (motion). A small store that the sensing sources write and
// the nodes / the settings panel read. App-neutral: what an app does with the values is the app's plugin. The browser asks the person for permission
// when an input is switched on; nothing starts by itself and no picture or sound is ever stored or sent anywhere.
import { LiveMusic, analyzeMusic, musicFrameAt, motionBetween, NO_MUSIC, type MusicAnalysis, type MusicFeatures } from "../../analysis/src";
import type { NodeTypeDef, Plugin, PortDef } from "../../core/src";
import { acquireCamera } from "./cameraStream";

export const BANDS = 8;
/** Where the audio features come from: the microphone, or a song file loaded and played here (the same nodes read both). */
export type AudioSource = "mic" | "song";
export type GainMode = "auto" | "manual";
export interface AudioInput { on: boolean; deviceId: string; /** 0.25..4, 1 = normal; used when `gainMode` is "manual" (the microphone and a song file) */ sensitivity: number; /** "auto": a song is levelled over the whole song, the microphone follows the loudness slowly (10-20 s); "manual": the one fixed `sensitivity` */ gainMode: GainMode; /** the gain in effect now (auto: what the follower chose; manual: `sensitivity`) */ gain: number; level: number; bands: number[]; low: number; mid: number; high: number; beat: boolean; bpm: number;
  bass: number; onset: boolean; onsetStrength: number; /** 0..1 within the beat */ phase: number; /** build-up 0..1 */ intensity: number; source: AudioSource;
  /** true while a song is the source and its analysis is ready: `songLookahead` / `songTimeline` give future values. False for the microphone (no look-ahead). */ lookahead: boolean;
  /** accents and bar: strength of the latest beat, beat in the bar (0..3), position in the bar, head-of-bar pulse */ beatStrength: number; beatInBar: number; barPhase: number; downbeat: boolean;
  /** band envelopes, smoothed loudness, silence, a gap in the drums, section (0 quiet / 1 body / 2 peak), build-up, drop pulse */ bassEnv: number; midEnv: number; highEnv: number; smooth: number; silent: boolean; rest: boolean; section: number; buildup: number; drop: boolean;
  /** the loaded song (name "" = none), its length and position in seconds, and whether it is being analysed / played */ song: { name: string; duration: number; position: number; bpm: number; loading: boolean; playing: boolean; paused: boolean }; error: string }
export interface CameraInput { on: boolean; deviceId: string; sensitivity: number; amount: number; x: number; y: number; grid: number[]; error: string }
export interface SenseState { audio: AudioInput; camera: CameraInput }

const key = (k: string) => `nodebase.sense.${k}`;
const saved = (k: string): { deviceId?: string; sensitivity?: number; gainMode?: GainMode } => { try { return JSON.parse(window.localStorage.getItem(key(k)) ?? "{}"); } catch { return {}; } };
const persist = () => { try { window.localStorage.setItem(key("audio"), JSON.stringify({ deviceId: state.audio.deviceId, sensitivity: state.audio.sensitivity, gainMode: state.audio.gainMode })); window.localStorage.setItem(key("camera"), JSON.stringify({ deviceId: state.camera.deviceId, sensitivity: state.camera.sensitivity })); } catch { /* ignore */ } };
const sa = typeof window === "undefined" ? {} : saved("audio"), sc = typeof window === "undefined" ? {} : saved("camera");
const state: SenseState = {
  audio: { on: false, deviceId: sa.deviceId ?? "", sensitivity: sa.sensitivity ?? 1, gainMode: sa.gainMode === "manual" ? "manual" : "auto", gain: 1, level: 0, bands: new Array(BANDS).fill(0), low: 0, mid: 0, high: 0, beat: false, bpm: 0, bass: 0, onset: false, onsetStrength: 0, phase: 0, intensity: 0, beatStrength: 0, beatInBar: 0, barPhase: 0, downbeat: false, bassEnv: 0, midEnv: 0, highEnv: 0, smooth: 0, silent: false, rest: false, section: 1, buildup: 0, drop: false, source: "mic", lookahead: false, song: { name: "", duration: 0, position: 0, bpm: 0, loading: false, playing: false, paused: false }, error: "" },
  camera: { on: false, deviceId: sc.deviceId ?? "", sensitivity: sc.sensitivity ?? 1, amount: 0, x: 0.5, y: 0.5, grid: new Array(16).fill(0), error: "" },
};
let ver = 0; const subs = new Set<() => void>(); const emit = () => { state.audio.lookahead = state.audio.source === "song" && songAn !== null; ver++; subs.forEach((f) => f()); };
export const senseState = (): SenseState => state;
export const senseVersion = (): number => ver;
export const subscribeSense = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Switch the audio gain between automatic and one manual value (the Sensitivity slider). */
export function setGainMode(m: GainMode): void { state.audio.gainMode = m; if (m === "manual") state.audio.gain = state.audio.sensitivity; persist(); live.setSensitivity(m === "manual" ? state.audio.sensitivity : 1); emit(); }
export function setSensitivity(kind: "audio" | "camera", v: number): void { state[kind].sensitivity = Math.max(0.25, Math.min(4, v)); persist(); if (kind === "audio" && state.audio.gainMode === "manual") state.audio.gain = state.audio.sensitivity; live.setSensitivity(state.audio.gainMode === "manual" ? state.audio.sensitivity : 1); emit(); }
export function setDevice(kind: "audio" | "camera", id: string): void { const was = state[kind].on; state[kind].deviceId = id; persist(); if (was) { void switchInput(kind, false).then(() => switchInput(kind, true)); } else emit(); }

const live = new LiveMusic();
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
  if (!on) { (kind === "audio" ? audioStop : camStop)?.(); if (kind === "audio") audioStop = null; else camStop = null; s.on = false; if (kind === "audio") Object.assign(state.audio, QUIET()); else Object.assign(state.camera, { amount: 0, x: 0.5, y: 0.5, grid: new Array(16).fill(0) }); emit(); return; }
  if (s.on) return; s.error = ""; if (kind === "audio") stopSong();
  try { if (kind === "audio") audioStop = await startAudio(); else camStop = await startCamera(); s.on = true; } catch (e) { s.error = msg(e); s.on = false; }
  emit();
}

const QUIET = () => ({ level: 0, low: 0, mid: 0, high: 0, beat: false, bpm: 0, bands: new Array(BANDS).fill(0), bass: 0, onset: false, onsetStrength: 0, phase: 0, intensity: 0, beatStrength: 0, beatInBar: 0, barPhase: 0, downbeat: false, bassEnv: 0, midEnv: 0, highEnv: 0, smooth: 0, silent: false, rest: false, section: 1, buildup: 0, drop: false });
/** A song's values with the manual gain applied to the loudness-type values (auto = the song is already levelled over its whole length, gain 1). */
function songGain(f: import("../../analysis/src").MusicFeatures): import("../../analysis/src").MusicFeatures {
  const a = state.audio, g = a.gainMode === "manual" ? a.sensitivity : 1; a.gain = g; if (g === 1) return f; const c = (v: number) => Math.max(0, Math.min(1, v * g));
  return { ...f, level: c(f.level), bass: c(f.bass), low: c(f.low), mid: c(f.mid), high: c(f.high), bands: f.bands.map(c), bassEnv: c(f.bassEnv), midEnv: c(f.midEnv), highEnv: c(f.highEnv), smooth: c(f.smooth) };
}
function applyFeatures(f: import("../../analysis/src").MusicFeatures): void {
  Object.assign(state.audio, { level: f.level, bass: f.bass, low: f.low, mid: f.mid, high: f.high, bands: f.bands, beat: f.beat > 0, onset: f.onset > 0, onsetStrength: f.onsetStrength, phase: f.phase, bpm: f.bpm, intensity: f.intensity,
    beatStrength: f.beatStrength, beatInBar: f.beatInBar, barPhase: f.barPhase, downbeat: f.downbeat > 0, bassEnv: f.bassEnv, midEnv: f.midEnv, highEnv: f.highEnv, smooth: f.smooth, silent: f.silent > 0, rest: f.rest > 0, section: f.section, buildup: f.buildup, drop: f.drop > 0 });
}

// ---- a song file as the audio source (analysed once; played here; the same nodes read it) ----
let songAn: MusicAnalysis | null = null, songCtx: AudioContext | null = null, songBuf: AudioBuffer | null = null, songNode: AudioBufferSourceNode | null = null, songStart = 0, songOffset = 0, songTimer: ReturnType<typeof setInterval> | null = null;
/** `?mute` in the page address plays through a gain of 0, so checks run without any sound. */
const songMuted = (): boolean => typeof location !== "undefined" && new URLSearchParams(location.search).has("mute");
/** Where the song is, in seconds: while playing the clock of the audio output, otherwise where it was paused / sought to. */
const songPos = (): number => (songNode && songCtx ? songOffset + (songCtx.currentTime - songStart) : state.audio.song.position);
const EMPTY_SONG = { name: "", duration: 0, position: 0, bpm: 0, loading: false, playing: false, paused: false };
/** Decode and analyse a song (any format the browser reads). Nothing is sent anywhere. Does not start it. */
export async function loadSong(name: string, data: ArrayBuffer, make: () => AudioContext = () => new AudioContext()): Promise<void> {
  const a = state.audio; stopSong(); a.error = ""; a.song = { ...EMPTY_SONG, loading: true }; emit();
  try {
    songCtx ??= make(); const b = await songCtx.decodeAudioData(data), mono = new Float32Array(b.length);
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < mono.length; i++) mono[i] += d[i] / b.numberOfChannels; }
    await new Promise((r) => setTimeout(r, 0)); songBuf = b; songAn = analyzeMusic(mono, b.sampleRate);
    a.song = { ...EMPTY_SONG, name, duration: songAn.duration, bpm: songAn.bpm };
  } catch { songAn = null; songBuf = null; a.song = { ...EMPTY_SONG }; a.error = "This file could not be read as audio."; }
  emit();
}
function killNode(): void { const n = songNode; songNode = null; if (n) { n.onended = null; try { n.stop(); } catch { /* already ended */ } } if (songTimer) { clearInterval(songTimer); songTimer = null; } }
/** Start the output at `t` seconds. The beat / bpm / onset values come from the analysis at the same time, so they follow any position at once. */
function startAt(t: number): void {
  if (!songCtx || !songBuf || !songAn) return; killNode(); const a = state.audio, ctx = songCtx, an = songAn;
  void ctx.resume(); const n = ctx.createBufferSource(); n.buffer = songBuf;
  if (songMuted()) { const g = ctx.createGain(); g.gain.value = 0; n.connect(g); g.connect(ctx.destination); } else n.connect(ctx.destination);
  n.onended = () => { if (songNode === n) stopSong(); }; songOffset = Math.max(0, Math.min(an.duration - 0.01, t)); songStart = ctx.currentTime; n.start(0, songOffset); songNode = n;
  a.source = "song"; a.song.playing = true; a.song.paused = false; a.song.position = songOffset;
  songTimer = setInterval(() => { const p = songPos(); a.song.position = p; applyFeatures(songGain(musicFrameAt(an, p))); emit(); }, 33); emit();
}
/** Play the loaded song (from the start, or from where it was paused / sought to). Switches the microphone off. */
export function playSong(): void { if (!songAn) return; void switchInput("audio", false); const a = state.audio.song; startAt(a.paused || a.position > 0 ? a.position : 0); }
/** Pause: the position is kept, the values go to 0 until it plays again. */
export function pauseSong(): void { const a = state.audio; if (!a.song.playing) return; const p = songPos(); killNode(); a.song.playing = false; a.song.paused = true; a.song.position = p; Object.assign(a, QUIET()); emit(); }
/** Move to `t` seconds. While playing it continues from there; while paused or stopped it only moves the position. The beat grid and tempo follow (they are read from the analysis at that time). */
export function seekSong(t: number): void {
  const a = state.audio; if (!songAn) return; const p = Math.max(0, Math.min(songAn.duration - 0.01, t));
  if (a.song.playing) startAt(p); else { a.song.position = p; a.song.paused = p > 0; emit(); }
}
/** Whether look-ahead is possible now: a song is the source and its whole analysis is ready. False for the microphone or when no song is loaded. */
export const lookaheadAvailable = (): boolean => state.audio.source === "song" && songAn !== null;
/**
 * The music values `dt` seconds AHEAD of the playing position (beat, downbeat, section, buildup, drop, rest, envelopes ...), read from the analysis made before playing, so a slow output (bubbles that take time to appear) can start early.
 * Follows seeking and pausing (null while the song is not playing). Returns null for the microphone or when no song is loaded: switch to a mode that allows delay.
 */
export function songLookahead(dt: number): MusicFeatures | null { return lookaheadAvailable() && songAn && state.audio.song.playing ? songGain(musicFrameAt(songAn, songPos() + Math.max(0, dt))) : null; }
/** The whole analysed song as arrays on a fixed time step (beats, downbeats, sections, build-up, drops, rests, envelopes ...), or null without a song. Read-only; do not change the arrays. */
export const songTimeline = (): MusicAnalysis | null => (lookaheadAvailable() ? songAn : null);
export function stopSong(): void {
  killNode(); const a = state.audio; const was = a.song.playing || a.song.paused || a.song.position > 0; a.song.playing = false; a.song.paused = false; a.song.position = 0;
  if (a.source === "song") Object.assign(a, QUIET()); if (was) emit();
}
/** Which source the Inputs panel offers (does not start anything; stops the one that is running). */
export function setAudioSource(src: AudioSource): void { if (state.audio.source === src) return; void switchInput("audio", false); stopSong(); state.audio.source = src; emit(); }

async function startAudio(): Promise<() => void> {
  const a = state.audio; const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(a.deviceId ? { deviceId: { exact: a.deviceId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.5; ctx.createMediaStreamSource(stream).connect(an);
  const spec = new Float32Array(an.frequencyBinCount), mag = new Float32Array(an.frequencyBinCount), wave = new Float32Array(an.fftSize); live.reset(); live.setSensitivity(a.gainMode === "manual" ? a.sensitivity : 1); state.audio.source = "mic";
  let peak = 0.3, last = performance.now() / 1000; // auto gain: a slow follower of the loudness (rises over ~3 s, falls over ~15 s), so a sudden sound does not make the level jump
  const tick = () => {
    an.getFloatFrequencyData(spec); an.getFloatTimeDomainData(wave); const now = performance.now() / 1000, dt = Math.min(0.2, now - last); last = now;
    let rms = 0; for (let i = 0; i < wave.length; i++) rms += wave[i] * wave[i]; rms = Math.sqrt(rms / wave.length); const raw = Math.min(1, Math.sqrt(rms) * 1.6);
    peak += (raw - peak) * (1 - Math.exp(-dt / (raw > peak ? 3 : 15)));
    const g = a.gainMode === "manual" ? a.sensitivity : Math.max(0.25, Math.min(8, 0.8 / Math.max(peak, 0.1))); a.gain = g;
    for (let i = 0; i < spec.length; i++) mag[i] = Math.max(0, Math.min(1, ((spec[i] + 100) / 70) * g)); // -100 dB..-30 dB -> 0..1
    applyFeatures(live.push(mag, ctx.sampleRate, Math.max(0, Math.min(1, raw * g)), now)); emit();
  };
  const timer = setInterval(tick, 33);
  return () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
}

async function startCamera(): Promise<() => void> {
  const c = state.camera; const lease = await acquireCamera(c.deviceId); const stream = lease.stream;
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream; await v.play(); video = v;
  const W = 64, H = 48, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", { willReadFrequently: true })!; let prev: Uint8Array | null = null;
  const timer = setInterval(() => {
    g.drawImage(v, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; const grey = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) grey[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    const m = motionBetween(prev, grey, W, H, { gain: 4 * c.sensitivity }); prev = grey; Object.assign(c, { amount: m.amount, x: m.x, y: m.y, grid: m.grid }); emit();
  }, 66);
  return () => { clearInterval(timer); lease.release(); v.srcObject = null; video = null; };
}

// ---- nodes (a plugin any app can switch on; the values are read when the engine ticks) ----
const bundle = (name: string): PortDef => ({ name, type: "bundle", default: Float32Array.of(0) });
const one = (v: number) => Float32Array.of(v);
const node = (type: string, outs: string[], pick: () => Record<string, number | number[]>, extra: Partial<NodeTypeDef> = {}): NodeTypeDef => ({ type, params: [], inputs: () => [], outputs: () => outs.map(bundle), timeDependent: true, ...extra,
  evaluate(c) { const v = pick(); for (const k of outs) { const x = v[k]; c.outputs[k] = Array.isArray(x) ? Float32Array.from(x) : one(Number(x ?? 0)); } } });
const AHEAD_OUT = ["available", "beat", "downbeat", "onset", "beatStrength", "beatInBar", "barPhase", "section", "buildup", "drop", "rest", "silent", "bassEnv", "midEnv", "highEnv", "smooth", "level", "bass", "low", "mid", "high", "intensity"] as const;
export const senseNodeTypes: NodeTypeDef[] = [
  node("sense.audio.level", ["level"], () => ({ level: state.audio.level }), { category: "Input/Audio", help: { summary: "How loud the microphone is (0..1). Switch the input on in the Inputs panel.", ports: { level: "0..1" } } }),
  node("sense.audio.bands", ["low", "mid", "high", "bands", "bass"], () => ({ low: state.audio.low, mid: state.audio.mid, high: state.audio.high, bands: state.audio.bands, bass: state.audio.bass }), { category: "Input/Audio", help: { summary: "Low / mid / high levels, 8 band levels and the bass (20-150 Hz) of the microphone or the playing song (0..1).", ports: { bands: "8 values, low to high", bass: "20-150 Hz, 0..1" } } }),
  node("sense.audio.beat", ["beat", "bpm", "phase"], () => ({ beat: state.audio.beat ? 1 : 0, bpm: state.audio.bpm, phase: state.audio.phase }), { category: "Input/Audio", help: { summary: "1 for a short moment on every beat of the music; bpm is the estimated tempo (0 until it is known); phase is 0..1 inside the current beat.", ports: { beat: "pulse 0/1", bpm: "beats per minute", phase: "0..1 within the beat" } } }),
  node("sense.audio.onset", ["onset", "strength"], () => ({ onset: state.audio.onset ? 1 : 0, strength: state.audio.onsetStrength }), { category: "Input/Audio", help: { summary: "1 for a short moment each time a new sound starts (a drum hit, a note); strength is how hard, fading out.", ports: { onset: "pulse 0/1", strength: "0..1, fades" } } }),
  node("sense.audio.intensity", ["intensity"], () => ({ intensity: state.audio.intensity }), { category: "Input/Audio", help: { summary: "Build-up of the music over the last few seconds (0..1): rises into a chorus, falls in a break.", ports: { intensity: "0..1" } } }),
  node("sense.audio.accent", ["strength", "beatInBar", "barPhase", "downbeat"], () => ({ strength: state.audio.beatStrength, beatInBar: state.audio.beatInBar, barPhase: state.audio.barPhase, downbeat: state.audio.downbeat ? 1 : 0 }), { category: "Input/Audio", help: { summary: "How strong the latest beat is (an accent), which beat of the bar it is (0 = the head, 4/4 assumed) and a pulse on the head of every bar.", ports: { strength: "0..1, fades over the beat", beatInBar: "0..3", barPhase: "0..1 within the bar", downbeat: "pulse 0/1" } } }),
  node("sense.audio.envelope", ["bass", "mid", "high", "smooth"], () => ({ bass: state.audio.bassEnv, mid: state.audio.midEnv, high: state.audio.highEnv, smooth: state.audio.smooth }), { category: "Input/Audio", help: { summary: "Short envelopes (quick rise, 0.2 s fall) of the bass, mid and high sound, and the overall loudness smoothed over about a second.", ports: { bass: "0..1", mid: "0..1", high: "0..1", smooth: "0..1, about 1 s" } } }),
  node("sense.audio.section", ["section", "buildup", "drop"], () => ({ section: state.audio.section, buildup: state.audio.buildup, drop: state.audio.drop ? 1 : 0 }), { category: "Input/Audio", help: { summary: "Where the music is: section 0 quiet / 1 body / 2 peak, how strongly it is building up toward a peak, and a pulse when a peak starts after a quiet or building part.", ports: { section: "0 quiet, 1 body, 2 peak", buildup: "0..1", drop: "pulse 0/1" } } }),
  node("sense.audio.rest", ["silent", "rest"], () => ({ silent: state.audio.silent ? 1 : 0, rest: state.audio.rest ? 1 : 0 }), { category: "Input/Audio", help: { summary: "silent = 1 while the sound is almost silent; rest = 1 while nothing new has started for half a second (a gap or break in the drums).", ports: { silent: "0/1", rest: "0/1" } } }),
  { type: "sense.audio.ahead", category: "Input/Audio", timeDependent: true, tags: ["input", "music"], params: [{ name: "ahead", default: 0.3, min: 0, max: 5, group: "Input" }], inputs: () => [], outputs: () => AHEAD_OUT.map(bundle),
    help: { summary: "The music values a little AHEAD of the playing song (set 'ahead' in seconds), from the analysis made before playing, so slow outputs can start early. 'available' is 0 for the microphone (no look-ahead; use the normal nodes and allow a delay) and 1 while a song is playing.", ports: { available: "1 = look-ahead is possible" } },
    evaluate(c) { const f = songLookahead(Number(c.params.ahead ?? 0.3)); c.outputs.available = one(f ? 1 : 0); const o = f ?? NO_MUSIC; for (const k of AHEAD_OUT) if (k !== "available") c.outputs[k] = one(Number((o as unknown as Record<string, number>)[k] ?? 0)); } },
  node("sense.audio.song", ["playing", "position", "duration", "paused"], () => ({ playing: state.audio.song.playing ? 1 : 0, position: state.audio.song.position, duration: state.audio.song.duration, paused: state.audio.song.paused ? 1 : 0 }), { category: "Input/Audio", help: { summary: "The song loaded in the Inputs panel: whether it is playing or paused, the position and the length in seconds.", ports: { playing: "0/1", paused: "0/1", position: "seconds", duration: "seconds" } } }),
  node("sense.camera.motion", ["amount", "x", "y", "grid"], () => ({ amount: state.camera.amount, x: state.camera.x, y: state.camera.y, grid: state.camera.grid }), { category: "Input/Camera", help: { summary: "How much of the camera picture is moving (0..1), where the movement is (x, y 0..1) and a 4 x 4 grid of movement.", ports: { amount: "0..1", x: "0..1 left to right", y: "0..1 top to bottom", grid: "16 values" } } }),
];
export const sensePlugin: Plugin = { id: "sense", version: "0.2.0", name: "Live inputs", description: "Microphone or a song file (level, bands, bass, onset, beat, build-up) and camera (motion) as nodes.", register(host) { senseNodeTypes.forEach((n) => host.registerNodeType(n)); } };
