// B シミュレーション: シリコンチューブ × バイオメタル。断面図（直径・線の位置・縮み）と側面の曲がりを、線ごとの駆動 0〜1 で見る。
// 値は構造パネル（actuator.design）と同じノードから読む。値の出典の状態（橙）はそちらと同じ。
// B simulation panel: cross-section (diameter, wire positions, strain) and side bend for per-wire drive 0..1. Values come from the same node as the Structure panel.
import type { PanelApi, PanelDef } from "../../core/src";
import { domWidgets } from "./widgets";
import { UnitDesignController, designFields, provColor } from "./unitdesign";
import { tubeBend, approxBendMm, epsForBend, chainBend, type TubeBendOut } from "./tubebend";

const WIRES = ["E", "N", "W", "S"], ANG = [0, 90, 180, 270];
/** The per-wire test drive (0..1) of each of up to 3 segments, shared by the Tube × SMA panel and the 3D view; session only, never saved. */
export const tubeDrives: [number, number, number, number][] = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
/** The segment the sliders and the cross-section show (0-based). */
export const tubeSel = { i: 0 };
export const tubeDrive = (): [number, number, number, number] => tubeDrives[Math.max(0, Math.min(2, tubeSel.i))];
const driveSubs = new Set<() => void>();
export const onTubeDrive = (f: () => void): (() => void) => { driveSubs.add(f); return () => { driveSubs.delete(f); }; };
const driveChanged = () => driveSubs.forEach((f) => f());
/** Tell the pictures that the drive changed (used by the Poses panel while it plays). */
export const notifyTubeDrive = (): void => driveChanged();
let driveSource: ((nSeg: number) => [number, number, number, number][] | null) | null = null;
/** Another panel (Poses, while it plays) may supply the drive that the pictures show instead of the Tube × SMA sliders. Return null to use the sliders. */
export const setTubeDriveSource = (f: ((nSeg: number) => [number, number, number, number][] | null) | null): void => { driveSource = f; };
/** The per-wire drive of the first nSeg segments as the pictures (Tube Viewer, Tube 3D) show it now: a playing clip of Poses, else the sliders. */
export const tubeRows = (nSeg: number): [number, number, number, number][] => driveSource?.(nSeg) ?? tubeDrives.slice(0, nSeg);
/** DOM-free: the B result for the current design values and per-wire drive. */
export function tubeResult(values: Record<string, number>, drive: [number, number, number, number]): TubeBendOut {
  return tubeBend({ lengthMm: values.segLenMm, wireOffsetMm: values.wireOffsetMm, epsPct: values.epsPct, drive });
}
/** A (many-unit approximation) versus B: the one-wire bend B gives, the bend A uses now, and the contraction that would make B match A. */
export function abLine(values: Record<string, number>): string {
  const b = approxBendMm({ lengthMm: values.segLenMm, wireOffsetMm: values.wireOffsetMm, epsPct: values.epsPct }), a = values.maxMm, e = epsForBend({ lengthMm: values.segLenMm, wireOffsetMm: values.wireOffsetMm }, a), off = Math.abs(b - a) > 0.3 * Math.max(a, 1e-6);
  return `A ${a.toFixed(1)} mm / B ${b.toFixed(1)} mm${off ? ` ⚠ 食い違い: B を A に合わせる縮み率は ${e.toFixed(2)}%` : " ✓"} / A ${a.toFixed(1)} mm vs B ${b.toFixed(1)} mm${off ? ` ⚠ mismatch: contraction ${e.toFixed(2)}% would match` : " ✓"}`;
}
/** Readout lines (fixed count so the layout never moves). */
export function tubeLines(values: Record<string, number>, o: TubeBendOut): string[] {
  const f = (v: number, d = 1) => v.toFixed(d), W = (g: (i: number) => string) => WIRES.map((w, i) => `${w} ${g(i)}`).join("  ");
  return [
    `⌀ ${f(values.diaMm)} mm · L ${f(values.segLenMm, 0)} mm · r ${f(values.wireOffsetMm)} mm`,
    `縮み率 ${W((i) => `${f(o.strainPct[i])}%`)} / strain ${W((i) => `${f(o.strainPct[i])}%`)}`,
    `縮み量 ${W((i) => f(o.contractMm[i], 2))} mm / contraction ${W((i) => f(o.contractMm[i], 2))} mm`,
    `曲げ角 ${f(o.angleDeg)}° 向き ${f(o.dirDeg, 0)}° / angle ${f(o.angleDeg)}° dir ${f(o.dirDeg, 0)}°`,
    `先端 横 ${f(o.tipLatMm)} mm 高さ ${f(o.tipHeightMm)} mm / tip lateral ${f(o.tipLatMm)} mm height ${f(o.tipHeightMm)} mm`,
    abLine(values),
  ];
}

interface El { textContent: string | null; style: Record<string, string>; value?: string; type?: string; appendChild(c: unknown): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void }
interface Host extends El { ownerDocument: { createElement(tag: string): El; createElementNS(ns: string, tag: string): El } }

export const tubeSimPanel: PanelDef = {
  id: "actuator.tubesim",
  title: "チューブ × SMA / Tube × SMA",
  slot: "own", maxInstances: 1, minSize: { w: 320, h: 200 },
  mount(container, api: PanelApi) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api), NS = "http://www.w3.org/2000/svg";
    const wrap = doc.createElement("div"); wrap.style.display = "flex"; wrap.style.gap = "12px"; wrap.style.flexWrap = "wrap"; wrap.style.alignItems = "flex-start"; wrap.style.padding = "6px"; host.appendChild(wrap);
    const col = () => { const c = doc.createElement("div"); c.style.flex = "0 0 auto"; wrap.appendChild(c); return c; };
    const c1 = col(), c4 = col(); c1.style.width = "min(280px, 100%)"; c4.style.width = "min(420px, 100%)";
    const note = doc.createElement("div"); note.style.fontSize = "11px"; note.style.height = "28px"; note.textContent = "幾何だけ（チューブの剛性・摩擦・熱は含まない） / Geometry only: no tube stiffness, friction or heat."; c1.appendChild(note);
    const OR = ["segLenMm", "wireOffsetMm", "epsPct"], orange: El[] = OR.map(() => { const d = doc.createElement("div"); d.style.fontSize = "11px"; d.style.color = provColor("none"); d.style.minHeight = "14px"; c1.appendChild(d); return d; });
    const segRow = doc.createElement("label"); segRow.style.display = "grid"; segRow.style.gridTemplateColumns = "1fr 56px"; segRow.style.gap = "6px"; segRow.style.alignItems = "center"; c1.appendChild(segRow);
    const segName = doc.createElement("span"); segName.textContent = "節 / Segment"; segRow.appendChild(segName);
    const segIn = doc.createElement("input"); segIn.type = "number"; segIn.setAttribute("min", "1"); segIn.setAttribute("max", "3"); segIn.setAttribute("step", "1"); segIn.value = String(tubeSel.i + 1); segIn.setAttribute("data-testid", "tube-seg"); segIn.style.width = "56px"; segRow.appendChild(segIn);
    const sliders: { r: El; v: El }[] = [];
    segIn.addEventListener("change", () => { const n = Math.max(1, Math.min(Math.round(ctl.values().segments), Math.round(Number(segIn.value) || 1))); tubeSel.i = n - 1; segIn.value = String(n); sliders.forEach((s, i) => { s.r.value = String(tubeDrive()[i]); s.v.textContent = tubeDrive()[i].toFixed(2); }); refresh(); driveChanged(); });
    for (let i = 0; i < 4; i++) {
      const row = doc.createElement("label"); row.style.display = "grid"; row.style.gridTemplateColumns = "24px 1fr 40px"; row.style.gap = "6px"; row.style.alignItems = "center"; c1.appendChild(row);
      const n = doc.createElement("span"); n.textContent = WIRES[i]; row.appendChild(n);
      const r = doc.createElement("input"); r.type = "range"; r.setAttribute("min", "0"); r.setAttribute("max", "1"); r.setAttribute("step", "0.01"); r.value = String(tubeDrive()[i]); r.setAttribute("data-testid", `tube-drive-${WIRES[i]}`); row.appendChild(r);
      const v = doc.createElement("span"); v.textContent = tubeDrive()[i].toFixed(2); row.appendChild(v); sliders.push({ r, v });
      r.addEventListener("change", () => { tubeDrive()[i] = Number(r.value); v.textContent = tubeDrive()[i].toFixed(2); refresh(); driveChanged(); });
      r.addEventListener("input", () => { tubeDrive()[i] = Number(r.value); v.textContent = tubeDrive()[i].toFixed(2); refresh(); driveChanged(); });
    }
    const lines: El[] = []; for (let i = 0; i < 7; i++) { const d = doc.createElement("div"); d.style.fontFamily = "monospace"; d.style.fontSize = "11px"; d.style.whiteSpace = "pre-wrap"; d.style.minHeight = "30px"; c4.appendChild(d); lines.push(d); }
    const toA = domWidgets().domActionButton({ label: "B → A: 曲げ量に反映 / Use B bend for A", title: "B の 1 本駆動の曲げを、数千本の近似（1 節の曲げ量）に入れる / sets the segment bend of the many-unit approximation from B", testId: "tube-to-a", onClick: () => { const v = ctl.values(); ctl.set("maxMm", Math.round(approxBendMm({ lengthMm: v.segLenMm, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }) * 10) / 10); refresh(); } });
    c4.appendChild(toA.el);
    const refresh = () => {
      const v = ctl.values(), o = tubeResult(v, tubeDrive()), nSeg = Math.max(1, Math.min(3, Math.round(v.segments))); if (tubeSel.i >= nSeg) { tubeSel.i = nSeg - 1; segIn.value = String(nSeg); }
      const chain = chainBend({ lengthMm: v.segLenMm, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }, tubeDrives.slice(0, nSeg));
      OR.forEach((k, i) => { const f = designFields.find((x) => x.key === k)!; orange[i].textContent = f.prov === "sourced" ? "" : `${f.ja}: ${f.prov === "none" ? "出典なし" : "推定"} / ${f.en}: ${f.prov === "none" ? "no source" : "estimate"}`; });
      tubeLines(v, o).forEach((t, i) => { lines[i].textContent = t; });
      lines[6].textContent = `全体 ${nSeg} 節: 先端 横 ${chain.tipDistMm.toFixed(1)} mm 高さ ${chain.tipHeightMm.toFixed(1)} mm 曲げ角の和 ${chain.totalAngleDeg.toFixed(0)}° / whole ${nSeg} seg: tip lateral ${chain.tipDistMm.toFixed(1)} mm height ${chain.tipHeightMm.toFixed(1)} mm sum of bends ${chain.totalAngleDeg.toFixed(0)}°`;
    };
    refresh();
    const off = api.on(() => refresh());
    return () => { off(); toA.dispose(); };
  },
};

/** Tube × SMA Viewer: the cross-section (diameter, wire positions, strain) and the side view of the chain, in their own panel. The sliders and numbers are in the Tube × SMA panel; the two share the drive, so moving a slider redraws this at once. */
export const tubeViewPanel: PanelDef = {
  id: "actuator.tubeview",
  title: "チューブ図 / Tube View",
  slot: "own", maxInstances: 1, minSize: { w: 240, h: 200 },
  mount(container, api: PanelApi) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api), NS = "http://www.w3.org/2000/svg";
    const wrap = doc.createElement("div"); wrap.style.display = "flex"; wrap.style.gap = "12px"; wrap.style.flexWrap = "wrap"; wrap.style.alignItems = "flex-start"; wrap.style.padding = "6px"; host.appendChild(wrap);
    const cs = doc.createElementNS(NS, "svg"); cs.setAttribute("viewBox", "0 0 200 160"); cs.style.width = "200px"; cs.style.height = "160px"; cs.style.flex = "0 0 auto"; wrap.appendChild(cs);
    const sv = doc.createElementNS(NS, "svg"); sv.setAttribute("viewBox", "0 0 200 220"); sv.style.width = "200px"; sv.style.height = "210px"; sv.style.flex = "0 0 auto"; wrap.appendChild(sv);
    const el = (tag: string, a: Record<string, string>) => { const e = doc.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const refresh = () => {
      const v = ctl.values(), nSeg = Math.max(1, Math.min(3, Math.round(v.segments))), rows = tubeRows(nSeg), o = tubeResult(v, rows[Math.max(0, Math.min(nSeg - 1, tubeSel.i))]);
      const chain = chainBend({ lengthMm: v.segLenMm, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }, rows);
      // cross-section: tube circle (to scale, 12 px/mm), wires at r, size by strain
      cs.textContent = ""; const sc = 12, R = (v.diaMm / 2) * sc, cx = 100, cy = 80;
      cs.appendChild(el("circle", { cx: String(cx), cy: String(cy), r: String(R), fill: "none", stroke: "currentColor", "stroke-width": "1.5" }));
      cs.appendChild(el("line", { x1: String(cx - R), y1: String(cy + R + 12), x2: String(cx + R), y2: String(cy + R + 12), stroke: "currentColor", "stroke-width": "1" }));
      const dim = el("text", { x: String(cx), y: String(cy + R + 24), "text-anchor": "middle", "font-size": "9", fill: "currentColor" }); dim.textContent = `⌀ ${v.diaMm.toFixed(1)} mm`; cs.appendChild(dim);
      for (let i = 0; i < 4; i++) { const a = (ANG[i] * Math.PI) / 180, k = o.strainPct[i] / Math.max(v.epsPct, 1e-6); cs.appendChild(el("circle", { cx: String(cx + Math.cos(a) * v.wireOffsetMm * sc), cy: String(cy - Math.sin(a) * v.wireOffsetMm * sc), r: String(2 + 2 * (isFinite(k) ? k : 0)), fill: k > 0.01 ? "#e05040" : "#888" })); }
      // side view: the chain projected on the vertical plane through the tip (to scale; one segment keeps 130 px per its length, a chain is scaled to fit)
      sv.textContent = ""; const s2 = (nSeg > 1 ? 100 : 130) / (Math.max(v.segLenMm, 1) * nSeg), tip = chain.centre[chain.centre.length - 1], ph = Math.hypot(tip[0], tip[2]) < 1e-6 ? 0 : Math.atan2(tip[2], tip[0]), cph = Math.cos(ph), sph = Math.sin(ph);
      const pts = chain.centre.map((p) => `${100 + (p[0] * cph + p[2] * sph) * s2},${190 - p[1] * s2}`).join(" ");
      sv.appendChild(el("line", { x1: "100", y1: "190", x2: "100", y2: String(190 - (nSeg * Math.max(v.segLenMm, 1)) * s2), stroke: "currentColor", "stroke-width": "1", "stroke-dasharray": "4 3", "stroke-opacity": "0.7" }));
      sv.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": "1.2", "stroke-dasharray": "2 3", "stroke-opacity": "0.45", points: chain.centre.map((p) => `${100 - (p[0] * cph + p[2] * sph) * s2},${190 - p[1] * s2}`).join(" ") }));
      const lg = el("text", { x: "4", y: "214", "font-size": "8", fill: "currentColor" }); lg.textContent = "┄ 中心線 · ⋯ 反対側 / ┄ centre · ⋯ mirror"; sv.appendChild(lg);
      sv.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": String(Math.max(2, v.diaMm * s2)), "stroke-opacity": "0.25", "stroke-linecap": "round", points: pts }));
      sv.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": "1.5", points: pts }));
      for (const e of chain.ends) sv.appendChild(el("circle", { cx: String(100 + (e[0] * cph + e[2] * sph) * s2), cy: String(190 - e[1] * s2), r: "2.5", fill: "currentColor" }));
    };
    refresh();
    const off = api.on(() => refresh()), offD = onTubeDrive(() => refresh());
    return () => { off(); offD(); };
  },
};
