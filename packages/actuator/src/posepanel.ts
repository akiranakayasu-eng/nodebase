// 動きの型パネル: 形（ポーズ）を選んで線ごとの駆動を決め、形から形へ移る手順を一定時間で繰り返して見る。
// Poses panel: pick a pose and set the wire drive of each segment, then play a clip that goes from pose to pose and loops. The drive layout equals motionDrive's.
import type { PanelApi, PanelDef } from "../../core/src";
import { domWidgets, numberRow } from "./widgets";
import { UnitDesignController } from "./unitdesign";
import { chainBend } from "./tubebend";
import { tubeDrives, setTubeDriveSource, notifyTubeDrive } from "./tubesim";
import { presetPoses, parseClip, clipDrive, clipLengthS, longestOnS, type Pose } from "./poses";

/** Session state shared by the panel and the actuator.unitmotion node: the pose library (a copy of the presets, editable) and the clip text. Not saved yet. */
export const poseState = { lib: presetPoses.map((p) => ({ name: p.name, drives: p.drives.map((d) => d.slice()) })) as Pose[], clip: "直立:1:1, E に曲げる:1:1, S 字:1:1, 直立:1:0", sel: 0, seg: 0 };
/** What is saved with the file (app.<appId>.poses): the pose library and the clip text. */
export interface PoseSave { lib: { name: string; drives: number[][] }[]; clip: string }
export const poseSnapshot = (): PoseSave => ({ lib: poseState.lib.map((p) => ({ name: p.name, drives: p.drives.map((d) => d.slice()) })), clip: poseState.clip });
/** Take saved poses (anything that is not the right shape is ignored, so an old or foreign file never breaks the panel). */
export function applyPoseSnapshot(v: unknown): void {
  const o = v as Partial<PoseSave> | undefined; if (!o || !Array.isArray(o.lib) || typeof o.clip !== "string") return;
  const lib = o.lib.filter((p) => p && typeof p.name === "string" && Array.isArray(p.drives) && p.drives.every((d) => Array.isArray(d) && d.length === 4 && d.every((x) => Number.isFinite(x)))).map((p) => ({ name: p.name, drives: p.drives.map((d) => d.slice()) })) as Pose[];
  if (!lib.length) return; poseState.lib = lib; poseState.clip = o.clip; poseState.sel = Math.min(poseState.sel, lib.length - 1);
}
/** Playback shared by the Poses panel (buttons, numbers) and the Poses Viewer (the picture). */
export const posePlay = { on: false, t0: 0, t: 0 };
const subs = new Set<() => void>();
// While the clip plays, the Tube Viewer and Tube 3D show it too (and follow the clock).
setTubeDriveSource((n) => (posePlay.on ? poseDriveNow(n) : null));
export const onPoseState = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
const changed = () => { subs.forEach((f) => f()); if (posePlay.on) notifyTubeDrive(); };
const WIRES = ["E", "N", "W", "S"];
/** One line of what a pose is: for each segment the wires that are on (E/N/W/S with the drive), or "off". */
export function describePose(p: Pose, nSeg: number): string {
  const seg = (d: number[] | undefined) => { const on = WIRES.map((w, i) => ((d?.[i] ?? 0) > 0.005 ? `${w} ${(d![i]).toFixed(2)}` : "")).filter(Boolean); return on.length ? on.join(" ") : "off"; };
  const parts = Array.from({ length: nSeg }, (_, i) => `${i + 1}: ${seg(p.drives[i])}`);
  return `節ごとの駆動 ${parts.join(" | ")} / drive per segment ${parts.join(" | ")}`;
}
const nowMs = () => (globalThis as unknown as { performance: { now(): number } }).performance.now();
/** The drive (per segment E,N,W,S) shown now: the clip at the playback time while playing, else the selected pose. Also moves the clock. */
export function poseDriveNow(nSeg: number): [number, number, number, number][] {
  const steps = parseClip(poseState.clip, poseState.lib); const t = posePlay.on ? (nowMs() - posePlay.t0) / 1000 : posePlay.t; posePlay.t = t;
  const cur = poseState.lib[Math.max(0, Math.min(poseState.lib.length - 1, poseState.sel))];
  const d = posePlay.on && steps.length ? clipDrive(t, steps, poseState.lib, nSeg, true) : (() => { const o = new Float32Array(nSeg * 4); for (let s = 0; s < nSeg; s++) for (let w = 0; w < 4; w++) o[s * 4 + w] = cur.drives[s]?.[w] ?? 0; return o; })();
  const rows: [number, number, number, number][] = []; for (let s = 0; s < nSeg; s++) rows.push([d[s * 4], d[s * 4 + 1], d[s * 4 + 2], d[s * 4 + 3]]);
  return rows;
}

interface El { textContent: string | null; style: Record<string, string>; value?: string; type?: string; appendChild(c: unknown): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void }
interface Host extends El { ownerDocument: { createElement(tag: string): El; createElementNS(ns: string, tag: string): El } }

export const posePanel: PanelDef = {
  id: "actuator.poses",
  title: "動きの型 / Poses",
  slot: "own", maxInstances: 1, minSize: { w: 320, h: 200 },
  mount(container, api: PanelApi) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api), NS = "http://www.w3.org/2000/svg";
    const wrap = doc.createElement("div"); wrap.style.display = "flex"; wrap.style.gap = "12px"; wrap.style.alignItems = "flex-start"; wrap.style.flexWrap = "wrap"; wrap.style.padding = "6px"; host.appendChild(wrap);
    const col = (w: string) => { const c = doc.createElement("div"); c.style.flex = "0 0 auto"; c.style.width = w; wrap.appendChild(c); return c; };
    const c1 = col("min(300px, 100%)"), c2 = col("min(420px, 100%)");
    const note = doc.createElement("div"); note.style.fontSize = "11px"; note.style.height = "42px"; note.textContent = "形は出発点の例で、実測ではありません。手順は「形:移る秒:止まる秒」を , でつなぐ。移りは直線で、加速・減速は機械応答が付けます。 / Poses are starting examples, not measured. A clip is pose:move s:hold s, comma-separated. Moves are linear; the mechanical response adds the ease."; c1.appendChild(note);
    const row = () => { const r = doc.createElement("div"); r.style.display = "flex"; r.style.gap = "4px"; r.style.flexWrap = "wrap"; r.style.minHeight = "26px"; c1.appendChild(r); return r; };
    const poseRow = row(); const poseBtns: { el: El; d: ReturnType<ReturnType<typeof domWidgets>["domToggleButton"]> }[] = [];
    const poseInfo = doc.createElement("div"); poseInfo.style.fontSize = "11px"; poseInfo.style.fontFamily = "monospace"; poseInfo.style.minHeight = "28px"; poseInfo.style.whiteSpace = "pre-wrap"; poseInfo.setAttribute("data-testid", "pose-info"); c1.appendChild(poseInfo);
    const nSegs = () => Math.max(1, Math.min(3, Math.round(ctl.values().segments)));
    const cur = () => poseState.lib[Math.max(0, Math.min(poseState.lib.length - 1, poseState.sel))];
    const drv = () => { const p = cur(), s = Math.max(0, Math.min(2, poseState.seg)); while (p.drives.length <= s) p.drives.push([0, 0, 0, 0]); return p.drives[s]; };
    const segRow = numberRow({ label: "節 / Segment", value: 1, min: 1, max: 3, step: 1, digits: 0, defaultValue: 1, testId: "pose-seg", onCommit: (x) => { const n = Math.max(1, Math.min(nSegs(), Math.round(x || 1))); poseState.seg = n - 1; segRow.set(n); refresh(); } });
    c1.appendChild(segRow.el);
    const wireRows: { el: unknown; set(v: number): void }[] = [];
    for (let i = 0; i < 4; i++) {
      const w = numberRow({ label: `${WIRES[i]} 線の駆動 / ${WIRES[i]} wire drive`, value: 0, min: 0, max: 1, step: 0.01, digits: 2, defaultValue: 0, testId: `pose-drive-${WIRES[i]}`, onCommit: (x) => { drv()[i] = Math.max(0, Math.min(1, x)); refresh(); changed(); } });
      c1.appendChild(w.el); wireRows.push(w);
    }
    const btnRow = row();
    const capture = domWidgets().domActionButton({ label: "Tube × SMA から取り込む / Copy from Tube × SMA", title: "Tube × SMA パネルのスライダーの値を、この形の全節に写す / copies the Tube × SMA sliders into every segment of this pose", testId: "pose-capture", onClick: () => { const p = cur(); p.drives = tubeDrives.map((d) => d.slice()); refresh(); changed(); } });
    btnRow.appendChild(capture.el);
    const clipLabel = doc.createElement("div"); clipLabel.style.fontSize = "11px"; clipLabel.textContent = "手順（形:移る秒:止まる秒） / Clip (pose:move s:hold s)"; c2.appendChild(clipLabel);
    const clipIn = doc.createElement("input"); clipIn.type = "text"; clipIn.value = poseState.clip; clipIn.style.width = "100%"; clipIn.style.boxSizing = "border-box"; clipIn.setAttribute("data-testid", "pose-clip"); c2.appendChild(clipIn);
    const play = posePlay;
    const playBtn = domWidgets().domToggleButton({ label: "再生・繰り返し / Play loop", title: "手順を繰り返して見る / plays the clip in a loop", testId: "pose-play", on: false, onToggle: () => { play.on = !play.on; play.t0 = now() - play.t * 1000; playBtn.update({ on: play.on, label: play.on ? "停止 / Stop" : "再生・繰り返し / Play loop" }); refresh(); } });
    const pr = doc.createElement("div"); pr.style.display = "flex"; pr.style.gap = "6px"; pr.style.minHeight = "26px"; pr.appendChild(playBtn.el); c2.appendChild(pr);
    const lines: El[] = []; for (let i = 0; i < 4; i++) { const d = doc.createElement("div"); d.style.fontFamily = "monospace"; d.style.fontSize = "11px"; d.style.whiteSpace = "pre-wrap"; d.style.minHeight = "30px"; c2.appendChild(d); lines.push(d); }
    const now = nowMs;
    clipIn.addEventListener("change", () => { poseState.clip = String(clipIn.value ?? ""); play.t = 0; play.t0 = now(); refresh(); changed(); });
    const refresh = () => {
      const v = ctl.values(), nSeg = nSegs(), steps = parseClip(poseState.clip, poseState.lib), total = clipLengthS(steps);
      if (poseState.seg >= nSeg) { poseState.seg = nSeg - 1; segRow.set(nSeg); }
      poseBtns.length = 0; poseRow.textContent = "";
      poseState.lib.forEach((p, i) => { const b = domWidgets().domToggleButton({ label: p.name, testId: `pose-${i}`, on: i === poseState.sel, onToggle: () => { poseState.sel = i; refresh(); } }); poseRow.appendChild(b.el); poseBtns.push({ el: b.el as El, d: b }); });
      poseInfo.textContent = describePose(cur(), nSeg);
      const d = drv(); wireRows.forEach((s, i) => s.set(d[i]));
      const rows = poseDriveNow(nSeg), t = play.t;
      const chain = chainBend({ lengthMm: v.segLenMm, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }, rows), worst = steps.length ? longestOnS(steps, poseState.lib, nSeg) : 0;
      lines[0].textContent = steps.length ? `${steps.length} 手順・全体 ${total.toFixed(1)} 秒で繰り返す / ${steps.length} steps, loop ${total.toFixed(1)} s` : "手順が読めません（形の名前を確かめる） / No steps: check the pose names";
      lines[1].textContent = `${play.on ? "再生中" : "停止中"} ${total > 0 ? (((t % total) + total) % total).toFixed(2) : "0.00"} 秒 / ${play.on ? "playing" : "stopped"} ${total > 0 ? (((t % total) + total) % total).toFixed(2) : "0.00"} s`;
      lines[2].textContent = `先端 横 ${chain.tipDistMm.toFixed(1)} mm 高さ ${chain.tipHeightMm.toFixed(1)} mm / tip lateral ${chain.tipDistMm.toFixed(1)} mm height ${chain.tipHeightMm.toFixed(1)} mm`;
      lines[3].textContent = `1 本の線が続けて通電する最長 ${worst.toFixed(1)} 秒${worst > 3 ? " ⚠ 3 秒を超える（保護がファームに無い）" : ""} / longest continuous wire-on ${worst.toFixed(1)} s${worst > 3 ? " ⚠ over 3 s (no protection in firmware)" : ""}`;
      changed();
    };
    refresh();
    const timer = (globalThis as unknown as { setInterval(f: () => void, ms: number): number; clearInterval(n: number): void }).setInterval(() => { if (play.on) { refresh(); notifyTubeDrive(); } }, 50);
    const off = api.on(() => refresh()), offS = () => {};
    return () => { (globalThis as unknown as { clearInterval(n: number): void }).clearInterval(timer); off(); offS(); capture.dispose(); playBtn.dispose(); };
  },
};

/** Poses Viewer: the picture of the unit (side view of the chain) for the playing clip or the selected pose. The buttons and numbers are in the Poses panel. */
export const poseViewPanel: PanelDef = {
  id: "actuator.poseview",
  title: "動き図 / Pose View",
  slot: "own", maxInstances: 1, minSize: { w: 200, h: 200 },
  mount(container, api: PanelApi) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api), NS = "http://www.w3.org/2000/svg";
    const sv = doc.createElementNS(NS, "svg"); sv.setAttribute("viewBox", "0 0 200 220"); sv.style.width = "200px"; sv.style.height = "210px"; host.appendChild(sv);
    const el = (tag: string, a: Record<string, string>) => { const e = doc.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const refresh = () => {
      const v = ctl.values(), nSeg = Math.max(1, Math.min(3, Math.round(v.segments))), rows = poseDriveNow(nSeg), chain = chainBend({ lengthMm: v.segLenMm, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }, rows);
      sv.textContent = ""; const s2 = (nSeg > 1 ? 100 : 130) / (Math.max(v.segLenMm, 1) * nSeg), tip = chain.centre[chain.centre.length - 1], ph = Math.hypot(tip[0], tip[2]) < 1e-6 ? 0 : Math.atan2(tip[2], tip[0]), cph = Math.cos(ph), sph = Math.sin(ph);
      const pts = chain.centre.map((p) => `${100 + (p[0] * cph + p[2] * sph) * s2},${190 - p[1] * s2}`).join(" ");
      sv.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": String(Math.max(2, v.diaMm * s2)), "stroke-opacity": "0.25", "stroke-linecap": "round", points: pts }));
      sv.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": "1.5", points: pts }));
    };
    refresh();
    const off = api.on(() => refresh()), offS = onPoseState(() => refresh());
    return () => { off(); offS(); };
  },
};
