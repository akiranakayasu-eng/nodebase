import type { PanelApi, PanelDef } from "../../core/src";
import { domWidgets } from "./widgets";
import { tubeRows } from "./tubesim";
import { realizeDrive, LIMITS } from "./dmx";
import { attachChartViewport } from "@nodebase/ui-model";
import { wireOn, maskDrive } from "./wiremask";

// 駆動グラフ: 選んだ 1 ユニットの 4 線 (E/N/W/S) の駆動を時間で重ねて見る。横軸 = 秒（直近 12 秒）、縦軸 = 電圧 V（= 駆動 × 電源電圧）。
// Drive graph: the four wires (E/N/W/S) of one unit over time. X = seconds (last 12 s), Y = volts (= drive × supply voltage).
/** The supply voltage of the wires is NOT known (no source): 5 V is a placeholder, shown in orange. Replace it when it is measured. / 電源電圧は出典なしの仮の値（橙）。 */
export const SUPPLY_V = { value: 5, sourced: false } as const;
export const GRAPH_SECONDS = 12;
const COLORS = ["#e5484d", "#30a46c", "#3e63dd", "#f5a524"], NAMES = ["E", "N", "W", "S"];
const ORANGE = "#c26a00";
interface El { style: Record<string, string>; appendChild(c: unknown): unknown; getBoundingClientRect(): { width: number; height: number }; ownerDocument: { createElement(tag: string): El }; width?: number; height?: number; textContent?: string | null; getContext?(k: string): unknown }
type G = { save?(): void; restore?(): void; rect?(x: number, y: number, w: number, h: number): void; clip?(): void; fillStyle: string; strokeStyle: string; lineWidth: number; font: string; textAlign: string; fillRect(...a: number[]): void; fillText(t: string, x: number, y: number): void; beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; stroke(): void; setLineDash?(a: number[]): void; clearRect(...a: number[]): void; strokeRect(...a: number[]): void; closePath(): void; fill(): void; globalAlpha: number };

/** Which node feeds the unit: the single-unit swarm "unit" if there is one, else "swarm". Follows the edge into its `drive` input back to the output it comes from. */
export function driveSource(api: Pick<PanelApi, "getGraph">): { swarm: string; from: [string, string] } | null {
  const g = api.getGraph(), ids = new Set(g.nodes.map((n) => n.id));
  for (const s of ["unit", "swarm"]) { if (!ids.has(s)) continue; const e = g.edges.find((x) => x.to[0] === s && x.to[1] === "drive"); if (e) return { swarm: s, from: [e.from[0], e.from[1]] }; }
  return null;
}
/** The 4 wires of segment `seg` of unit `unit` out of a drive bundle (segments × 4 per unit, unit-major; one unit's drive is repeated for every tentacle). */
export function wiresOf(d: ArrayLike<number>, per: number, unit: number, seg: number): number[] {
  const base = d.length === per ? 0 : unit * per; return [0, 1, 2, 3].map((k) => d[base + seg * 4 + k] ?? 0);
}

/** The bend (mm) of one segment at full drive on the node (13 mm unless set). */
export const NODE_MAX = (api: Pick<PanelApi, "getGraph">, id?: string): number => Number((api.getGraph().nodes.find((n) => n.id === id)?.params as Record<string, number> | undefined)?.maxMm ?? 13);
export const driveGraphPanel: PanelDef = {
  id: "actuator.drivegraph",
  title: "電圧 / Voltage",
  icon: "∿",
  slot: "own",
  minSize: { w: 240, h: 140 },
  maxInstances: 1,
  mount(container, api) {
    const host = container as unknown as El, doc = host.ownerDocument;
    host.style.display = "flex"; host.style.flexDirection = "row"; host.style.alignItems = "stretch";
    // Left column (as the graph editor lists its tracks): one row per wire with ON/OFF (the voltage itself) and show/hide (the line only).
    const side = doc.createElement("div"); side.style.flex = "0 0 138px"; side.style.width = "138px"; side.style.display = "flex"; side.style.flexDirection = "column"; side.style.gap = "6px"; side.style.padding = "6px 6px 0 4px"; side.style.boxSizing = "border-box"; host.appendChild(side);
    const mainCol = doc.createElement("div"); mainCol.style.flex = "1 1 0"; mainCol.style.minWidth = "0"; host.appendChild(mainCol);
    const bar = doc.createElement("div"); bar.style.display = "flex"; bar.style.flexWrap = "wrap"; bar.style.gap = "6px"; bar.style.alignItems = "center"; bar.style.minHeight = "28px"; bar.style.fontSize = "11px"; mainCol.appendChild(bar);
    const cv = doc.createElement("canvas"); cv.style.display = "block"; mainCol.appendChild(cv);
    let unit = 0, seg = 0, real = false, pairs = false; let xr: [number, number] | null = null, yr: [number, number] | null = null, lastPlot = { l: 44, t: 22, w: 100, h: 100 }, lastVmax = 5, lastX: [number, number] = [-GRAPH_SECONDS, 0]; const shown = [true, true, true, true]; const hist: { t: number; v: number[]; d: number[] }[] = []; let paused = false, frozen = 0, cursorT: number | null = null, dragging = false; let t0 = 0;
    const W = domWidgets();
    const head = doc.createElement("div"); head.style.fontSize = "10px"; head.style.color = "#888"; head.textContent = "ON/OFF · 表示 / ON/OFF · show"; side.appendChild(head);
    NAMES.forEach((nm, k) => {
      const row = doc.createElement("div"); row.style.display = "flex"; row.style.gap = "4px"; row.style.alignItems = "center"; row.style.height = "26px"; row.style.borderLeft = `4px solid ${COLORS[k]}`; row.style.paddingLeft = "4px";
      const on = W.domToggleButton({ label: `${nm} ON`, title: `${nm} 線の電圧を入り切り（OFF で 0 V になり、群・Tube 3D・出力の動きも止まる）/ switch the ${nm} wire's voltage on or off (OFF = 0 V; the swarm, Tube 3D and output stop moving that wire too)`, testId: `dg-wire-${nm}`, on: wireOn[k], onToggle: () => { wireOn[k] = !wireOn[k]; on.update({ on: wireOn[k] }); hist.length = 0; draw(); } });
      const eye = W.domToggleButton({ label: "◉", title: `${nm} 線の曲線を表示/非表示（電圧は変えない）/ show or hide the ${nm} curve (the voltage is not changed)`, testId: `dg-show-${nm}`, on: shown[k], onToggle: () => { shown[k] = !shown[k]; eye.update({ on: shown[k] }); draw(); } });
      row.appendChild(on.el); row.appendChild(eye.el); side.appendChild(row);
    });
    const lab = doc.createElement("span"); const info = doc.createElement("span"); info.style.color = ORANGE; info.style.flexBasis = "100%"; info.style.fontSize = "10px";
    const btn = (label: string, title: string, testId: string, f: () => void) => { const b = W.domActionButton({ label, title, testId, onClick: f }); bar.appendChild(b.el); return b; };
    btn("◀ ユニット / Unit", "前のユニット / previous unit", "dg-prev", () => { unit = Math.max(0, unit - 1); hist.length = 0; draw(); });
    bar.appendChild(lab);
    btn("▶", "次のユニット / next unit", "dg-next", () => { unit += 1; hist.length = 0; draw(); });
    btn("節 / Seg +", "次の節 / next segment", "dg-seg", () => { seg = (seg + 1) % 3; hist.length = 0; draw(); });
    const tg = W.domToggleButton({ label: "実機の出力 / Real output", title: "オン: 実機に出る形（1 本だけ・デューティ上限）。オフ: シミュレーションの駆動 / on: what the device gets (one wire, duty cap); off: the simulated drive", testId: "dg-real", on: real, onToggle: () => { real = !real; tg.update({ on: real }); hist.length = 0; draw(); } });
    bar.appendChild(tg.el);
    const pz = W.domToggleButton({ label: "止める / Pause", title: "グラフを止めて、縦の時刻線（グラフを押す・ドラッグ）で、その瞬間の各線の電圧と曲がりを見る / freeze the graph, then press or drag in it to read each wire's voltage and the bend at that moment", testId: "dg-pause", on: paused, onToggle: () => { paused = !paused; frozen = Date.now() / 1000; pz.update({ on: paused }); draw(); } });
    bar.appendChild(pz.el);
    const pr = W.domToggleButton({ label: "対の往復 / Pairs", title: "E−W と N−S の差を、往復の形で見る（+ 側はその色）/ show E−W and N−S as a back-and-forth (positive side in that wire's colour)", testId: "dg-pairs", on: pairs, onToggle: () => { pairs = !pairs; pr.update({ on: pairs }); draw(); } });
    bar.appendChild(pr.el); bar.appendChild(info);
    const sample = () => {
      const src = driveSource(api); if (!src) return null;
      const d = api.getOutput(src.from[0], src.from[1]) as Float32Array | undefined; if (!d || !d.length) return null;
      const segs = Math.max(1, Math.round(((api.getGraph().nodes.find((n) => n.id === src.swarm)?.params as Record<string, number> | undefined)?.segments) ?? 1)), per = segs * 4, s = Math.min(seg, segs - 1);
      const u = Math.min(unit, Math.max(0, Math.floor(d.length / per) - 1)); unit = u;
      // Same rule as Tube 3D: while a pose is chosen or a Poses clip plays (the Tube × SMA sliders / Poses source is not all zero), that is the drive shown; otherwise the unit's own drive from the node.
      const sl = tubeRows(segs), fromPoses = sl.length === segs && sl.some((r) => r.some((v) => v !== 0)), base = fromPoses ? Float32Array.from(sl.flat()) : maskDrive(d), bper = fromPoses ? segs * 4 : per;
      const uo = fromPoses ? 0 : u, one = Array.from(base.length === bper ? base : base.subarray(uo * bper, uo * bper + bper)), x = real ? realizeDrive(one) : one;
      return { v: wiresOf(x, per, 0, s), segs, s };
    };
    /** E−W and N−S as signed bands: x = time, y = difference (up = first wire, down = second), filled in that wire's colour; right axis = bend in mm (same scale as the Swarm 2D view). */
    function drawPairs(g: G, w: number, h: number, now: number, vmax: number) {
      const L = 60, R = 70, pw = w - L - R, mm = NODE_MAX(api, driveSource(api)?.swarm) * (real ? LIMITS.mainMax : 1), gap = 22, bh = Math.max(20, (h - 16 - gap - 18) / 2), X = (t: number) => L + ((t - (now - GRAPH_SECONDS)) / GRAPH_SECONDS) * pw;
      const pairsDef = [{ a: 0, b: 2, na: "E", nb: "W", top: 16 }, { a: 1, b: 3, na: "N", nb: "S", top: 16 + bh + gap }];
      g.font = "10px sans-serif"; g.textAlign = "left"; g.fillStyle = ORANGE; g.fillText("V・mm（仮 / provisional）", 4, 11);
      pairsDef.forEach((q) => {
        const mid = q.top + bh / 2, Y = (dv: number) => mid - (Math.max(-1, Math.min(1, dv / vmax)) * bh) / 2;
        g.strokeStyle = "#8884"; g.lineWidth = 1; g.strokeRect(L, q.top, pw, bh); g.setLineDash?.([4, 3]); g.beginPath(); g.moveTo(L, mid); g.lineTo(w - R, mid); g.stroke(); g.setLineDash?.([]);
        g.fillStyle = COLORS[q.a]; g.textAlign = "right"; g.fillText(`${q.na} +${vmax.toFixed(1)} V`, L - 3, q.top + 9); g.fillStyle = COLORS[q.b]; g.fillText(`${q.nb} −${vmax.toFixed(1)}`, L - 3, q.top + bh - 1);
        g.fillStyle = "#888"; g.textAlign = "left"; g.fillText(`${q.na} +${(mm).toFixed(0)} mm`, w - R + 3, q.top + 9); g.fillText(`${q.nb} −${(mm).toFixed(0)} mm`, w - R + 3, q.top + bh - 1); g.fillText("0", w - R + 3, mid + 3);
        for (let i = 1; i < hist.length; i++) {
          const p0 = hist[i - 1], p1 = hist[i], d0 = p0.v[q.a] - p0.v[q.b], d1 = p1.v[q.a] - p1.v[q.b];
          g.fillStyle = (d0 + d1) / 2 >= 0 ? COLORS[q.a] : COLORS[q.b]; g.globalAlpha = 0.75;
          g.beginPath(); g.moveTo(X(p0.t), mid); g.lineTo(X(p0.t), Y(d0)); g.lineTo(X(p1.t), Y(d1)); g.lineTo(X(p1.t), mid); g.closePath(); g.fill(); g.globalAlpha = 1;
        }
      });
      g.fillStyle = "#888"; g.textAlign = "center"; g.fillText("時間 / time (-12 … 0 s) · 上 = E・N 側, 下 = W・S 側 / up = E,N side, down = W,S side", L + pw / 2, h - 3);
      if (cursorT !== null && hist.length) { const ct = cursorT, p = hist.reduce((a, b) => (Math.abs(b.t - ct) < Math.abs(a.t - ct) ? b : a)), cx = X(p.t); g.strokeStyle = "#888"; g.beginPath(); g.moveTo(cx, 16); g.lineTo(cx, h - 18); g.stroke(); }
    }
    function draw() {
      const r = host.getBoundingClientRect(), w = Math.max(100, Math.floor(mainCol.getBoundingClientRect().width)), h = Math.max(80, Math.floor(r.height - Math.max(28, bar.getBoundingClientRect().height) - 2));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
      const g = cv.getContext?.("2d") as G | undefined; if (!g) return;
      g.clearRect(0, 0, w, h); g.fillStyle = "#888"; g.font = "11px sans-serif";
      const s = sample(); const now = paused ? frozen : Date.now() / 1000; if (!t0) t0 = now;
      if (!s) { g.fillText("— drive がつながっていません / no drive connected to the unit", 12, 20); return; }
      const maxDuty = real ? LIMITS.mainMax : 1, vmax = Math.max(0.1, maxDuty * SUPPLY_V.value);
      lab.textContent = ` ${unit + 1} · 節 seg ${s.s + 1}/${s.segs} `;
      info.textContent = `電源 ${SUPPLY_V.value} V は仮（出典なし）/ supply ${SUPPLY_V.value} V provisional (no source)` + (real ? ` · 上限 cap ${LIMITS.mainMax}` : "");
      if (!paused) hist.push({ t: now, v: s.v.map((x) => x * SUPPLY_V.value), d: s.v }); while (hist.length && now - hist[0].t > GRAPH_SECONDS) hist.shift();
      if (pairs) { drawPairs(g, w, h, now, vmax); return; }
      // Zoom / pan (attachChartViewport): x = seconds before now, y = volts. xr / yr null = the whole graph.
      const L = 44, R = 8, T = 22, B = 28, pw = w - L - R, ph = h - T - B, [x0, x1] = xr ?? [-GRAPH_SECONDS, 0], [y0, y1] = yr ?? [0, vmax]; lastPlot = { l: L, t: T, w: pw, h: ph }; lastVmax = vmax; lastX = [x0, x1];
      const X = (t: number) => L + (((t - now) - x0) / (x1 - x0)) * pw, Y = (v: number) => T + ph - ((v - y0) / (y1 - y0)) * ph;
      g.strokeStyle = "#8884"; g.lineWidth = 1; g.font = "10px sans-serif"; g.fillStyle = "#888"; g.textAlign = "right";
      for (let k = 0; k <= 4; k++) { const v = y0 + ((y1 - y0) * k) / 4, y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(v.toFixed(2), L - 4, y + 3); }
      g.textAlign = "center"; for (let k = 0; k <= 4; k++) { const x = L + (pw * k) / 4, tv = x0 + ((x1 - x0) * k) / 4; g.fillText(`${Math.abs(x1 - x0) < 4 ? tv.toFixed(1) : Math.round(tv)} s`, x, T + ph + 12); }
      g.fillStyle = ORANGE; g.textAlign = "left"; g.fillText("V（仮 / provisional）", 4, 12);
      g.fillStyle = "#888"; g.textAlign = "center"; g.fillText("時間 / time (s)", L + pw / 2, h - 3);
      if (cursorT !== null && (cursorT < now - GRAPH_SECONDS || cursorT > now)) cursorT = null;
      if (cursorT !== null && hist.length) {
        const ct = cursorT, p = hist.reduce((a, b) => (Math.abs(b.t - ct) < Math.abs(a.t - ct) ? b : a)), cx = X(p.t), mm = NODE_MAX(api, driveSource(api)?.swarm);
        g.strokeStyle = "#888"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, T); g.lineTo(cx, T + ph); g.stroke();
        const ew = mm * (p.d[0] - p.d[2]), ns = mm * (p.d[1] - p.d[3]);
        info.style.color = "inherit"; info.textContent = `${(p.t - now).toFixed(1)} s: E ${p.v[0].toFixed(2)} N ${p.v[1].toFixed(2)} W ${p.v[2].toFixed(2)} S ${p.v[3].toFixed(2)} V → 曲がり E–W ${ew >= 0 ? "+" : ""}${ew.toFixed(1)} mm（+ = E 側）· N–S ${ns >= 0 ? "+" : ""}${ns.toFixed(1)} mm（+ = N 側） / bend E–W ${ew.toFixed(1)} mm (+ = E), N–S ${ns.toFixed(1)} mm (+ = N)`;
      } else info.style.color = ORANGE;
      g.save?.(); g.beginPath(); g.rect?.(L, T, pw, ph); g.clip?.();
      for (let k = 0; k < 4; k++) {
        if (!shown[k]) continue;
        g.strokeStyle = COLORS[k]; g.lineWidth = 1.6; g.beginPath(); hist.forEach((p, i) => { const x = X(p.t), y = Y(p.v[k]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      }
      g.restore?.();
    }
    type Ev = { clientX: number; clientY: number; button?: number };
    const cvx = cv as unknown as { addEventListener(t: string, f: (e: Ev) => void): void; getBoundingClientRect(): { left: number; top: number; width: number } };
    const place = (e: Ev) => { const r = cvx.getBoundingClientRect(), x = e.clientX - r.left, now = paused ? frozen : Date.now() / 1000; cursorT = now + lastX[0] + ((x - lastPlot.l) / Math.max(1, lastPlot.w)) * (lastX[1] - lastX[0]); if (!paused) { paused = true; frozen = now; pz.update({ on: true }); } draw(); };
    cvx.addEventListener("pointerdown", (e) => {
      const r = cvx.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let hit = false;
      void y;
      if (!hit && (e.button ?? 0) === 0 && x > lastPlot.l) { dragging = true; place(e); }
    });
    cvx.addEventListener("pointermove", (e) => { if (dragging) place(e); });
    cvx.addEventListener("pointerup", () => { dragging = false; });
    (cv as unknown as { setAttribute(k: string, v: string): void }).setAttribute("data-testid", "dg-canvas"); (cv as unknown as { setAttribute(k: string, v: string): void }).setAttribute("title", "左の列で E/N/W/S の電圧 ON/OFF と曲線の表示/非表示 / use the left column for each wire's voltage ON/OFF and curve show/hide");
    // Zoom and pan like Blender's graph editor (the base's attachChartViewport): wheel = zoom, Ctrl+wheel = pan time, Shift+wheel = pan volts, middle drag = pan, Home = whole graph.
    const chart = attachChartViewport(cv as never, { get: () => ({ x: xr ?? [-GRAPH_SECONDS, 0], y: yr ?? [0, lastVmax] }), set: (r: { x: [number, number]; y: [number, number] } | null) => { xr = r ? r.x : null; yr = r ? r.y : null; draw(); }, plot: () => lastPlot, full: () => ({ x: [-GRAPH_SECONDS, 0], y: [0, lastVmax] }) });
    const off = api.on((e) => { if (e.type === "tick") draw(); }, { tick: true });
    draw();
    return () => { off(); chart.dispose(); };
  },
};
