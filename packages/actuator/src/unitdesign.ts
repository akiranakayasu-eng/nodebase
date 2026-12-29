// 構造設計パネル: 1 本のユニット（触手・指）の構造を決める。節の数・長さ・直径・線の本数・曲げ量。
// どのアプリでも同じパネルを使う。編集先は、対象の型（既定 actuator.swarm）のノードのパラメータ。基盤はアプリ名を知らない。
// Structure design panel for ONE unit: segments, segment length, diameter, wire count, bend. Edits the params of the node of the given type (default actuator.swarm).
import type { PanelApi, PanelDef } from "../../core/src";
import { unitCenterline } from "./unitgeom";
import { defaultUnitDef, type UnitDef } from "./unit";
import { domWidgets, type DomWidget, type NumberRowOpts } from "./widgets";

/** Provenance of a value (reference-first rule): "sourced" = from a named source; "estimate" = rough estimate from a source with large error; "none" = no source (shown in orange). */
export type Provenance = "sourced" | "estimate" | "none";
export interface DesignField { key: string; ja: string; en: string; min: number; max: number; step: number; unit?: string; prov: Provenance; source: string }
const SURVEY = "Tentacles Fever 論文 §2.2 / Parasitic Finger 論文 §3.1 (paper)";
const REPORT = "財団レポート 23-B-7 §2.4・図 4・図 5: 同じアクチュエータを Joint で直列に連結 / foundation report 23-B-7 §2.4, Fig. 4–5: identical actuators joined in series by Joints";
const POSTER = "多関節ポスター §2: 1〜3 節を吊り下げで検証 / multi-segment poster §2, verified hung at 1–3 segments";
const VIDEO = "動画 1 本からの推定、誤差 ±30〜50%、実測なし / estimate from 1 video, ±30–50%, not measured";
export const designFields: DesignField[] = [
  { key: "segments", ja: "節の数", en: "Segments", min: 1, max: 3, step: 1, prov: "sourced", source: `${POSTER}。${REPORT}` },
  { key: "segLenMm", ja: "1 節の長さ", en: "Segment length", min: 5, max: 300, step: 1, unit: "mm", prov: "none", source: `${SURVEY}: 1 本のチューブ長 110 mm。節に分けた長さはどの資料にも数値なし / tube 110 mm total; no source gives a per-segment length` },
  { key: "diaMm", ja: "直径", en: "Diameter", min: 1, max: 30, step: 0.5, unit: "mm", prov: "sourced", source: `${SURVEY}: シリコンチューブ径 5 mm（ChoreoSurf §2.2 も同じ） / silicone tube 5 mm` },
  { key: "wireCount", ja: "SMA の本数", en: "SMA wires", min: 2, max: 8, step: 1, prov: "sourced", source: `${SURVEY}: BioMetal Fiber 4 本（Flora は 3 方向で別機種） / 4 BioMetal Fiber wires (Flora has 3, a different model)` },
  { key: "maxMm", ja: "1 節の曲げ量", en: "Bend per segment", min: 0, max: 100, step: 0.5, unit: "mm", prov: "estimate", source: `約 11〜20 mm。${VIDEO}` },
  { key: "tauOn", ja: "立ち上がり時定数", en: "Rise time constant", min: 0.05, max: 10, step: 0.05, unit: "s", prov: "estimate", source: `立ち上がり 0.6〜2.0 s。論文の指令は 2 秒曲げ＋2 秒戻し（半サイン波）。${VIDEO}` },
  { key: "tauOff", ja: "戻り時定数", en: "Return time constant", min: 0.05, max: 10, step: 0.05, unit: "s", prov: "estimate", source: `戻り 0.9〜2.0 s。${VIDEO}` },
  { key: "wireOffsetMm", ja: "SMA 線の位置（中心から）", en: "SMA wire offset from axis", min: 0.2, max: 15, step: 0.1, unit: "mm", prov: "none", source: "出典なし。チューブ径 5 mm の内側の位置は未確認 / no source; wire position inside the 5 mm tube unconfirmed" },
  { key: "epsPct", ja: "SMA 線の縮み率（最大）", en: "SMA wire contraction (max)", min: 0, max: 10, step: 0.1, unit: "%", prov: "none", source: "出典なし。BioMetal Fiber の仕様書の値を要確認 / no source; check the BioMetal Fiber datasheet" },
  { key: "tauMech", ja: "機械応答（イーズ）", en: "Mechanical response (ease)", min: 0, max: 2, step: 0.05, unit: "s", prov: "none", source: "出典なし。基盤の既定値 0.25 s / no source; base default 0.25 s" },
];
/** Colour for a provenance: orange = needs a source. */
export const provColor = (p: Provenance): string => (p === "sourced" ? "inherit" : "#c26a00");
export const provLabel = (p: Provenance): string => (p === "sourced" ? "出典あり / sourced" : p === "estimate" ? "推定 / estimate" : "出典なし / no source");
const clamp = (f: DesignField, v: number) => Math.max(f.min, Math.min(f.max, f.step >= 1 ? Math.round(v) : v));

/** Node types that carry a `segments` parameter and must follow the unit's number of segments. */
const SEGMENT_NODES = ["actuator.swarm", "actuator.wave4", "actuator.motion", "actuator.unitmotion"];

/** DOM-free logic (testable): reads the target node's params and sets one field. */
export class UnitDesignController {
  constructor(private api: PanelApi, private nodeType = "actuator.swarm") {}
  /** The design target: the single unit (node "unit") when present, else the first node of the type. */
  nodeId(): string | null { const ns = this.api.getGraph().nodes; return (ns.find((n) => n.id === "unit" && n.type === this.nodeType) ?? ns.find((n) => n.type === this.nodeType))?.id ?? null; }
  /** The default of each field (the app's starting values; "back to default" of the number rows). */
  defaults(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const f of designFields) out[f.key] = f.key === "segLenMm" ? 110 : f.key === "diaMm" ? 5 : f.key === "wireCount" ? 4 : f.key === "tauMech" ? 0.25 : f.key === "wireOffsetMm" ? 1.5 : f.key === "epsPct" ? 4 : f.key === "segments" ? 1 : (defaultUnitDef as unknown as Record<string, number>)[f.key] ?? 1;
    return out;
  }
  values(): Record<string, number> {
    const n = this.api.getGraph().nodes.find((x) => x.id === this.nodeId()), out: Record<string, number> = {};
    for (const f of designFields) out[f.key] = Number((n?.params as Record<string, unknown> | undefined)?.[f.key] ?? (f.key === "segLenMm" ? 110 : f.key === "diaMm" ? 5 : f.key === "wireCount" ? 4 : f.key === "tauMech" ? 0.25 : f.key === "wireOffsetMm" ? 1.5 : f.key === "epsPct" ? 4 : (defaultUnitDef as unknown as Record<string, number>)[f.key] ?? 1));
    return out;
  }
  set(key: string, value: number): boolean {
    const f = designFields.find((x) => x.key === key), id = this.nodeId(); if (!f || !id || !Number.isFinite(value)) return false;
    const v = clamp(f, value);
    this.api.send({ type: "setParam", node: id, key, value: v });
    // The unit definition (segments, length, diameter, wires, bend) is shared: the other nodes of this type (the thousands) follow, and so do the drive makers for the segment count.
    for (const n of this.api.getGraph().nodes) if (n.type === this.nodeType && n.id !== id) this.api.send({ type: "setParam", node: n.id, key, value: v });
    // The number of segments is part of the unit too (one unit = a chain of joints, the installation repeats that unit): the drive makers must agree with it, or a driver's length no longer matches the swarm.
    if (key === "segments") for (const n of this.api.getGraph().nodes) if (SEGMENT_NODES.includes(n.type) && n.type !== this.nodeType && n.id !== id) this.api.send({ type: "setParam", node: n.id, key, value: v });
    return true;
  }
  /** The shape for the preview: a unit def from the values, and the centre line when a given wire of the first segment is driven. */
  preview(drive = 1): { def: UnitDef; line: [number, number, number][] } {
    const v = this.values(), wc = Math.round(v.wireCount), def: UnitDef = { ...defaultUnitDef, segments: Math.round(v.segments), maxMm: v.maxMm, tauOn: v.tauOn, tauOff: v.tauOff, tauMech: v.tauMech, segLenMm: v.segLenMm, diaMm: v.diaMm, ...(wc === 4 ? {} : { wires: Array.from({ length: wc }, (_, k) => (360 * k) / wc) }) };
    const x = new Array(def.segments * wc).fill(0); x[0] = drive;
    return { def, line: unitCenterline(def, x) };
  }
}

interface El { textContent: string | null; style: Record<string, string>; className?: string; value?: string; type?: string; appendChild(c: unknown): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void }
interface Host extends El { ownerDocument: { createElement(tag: string): El; createElementNS(ns: string, tag: string): El } }

/** Design panel: the numbers only (slot "own": a tab of the Unit layout). The picture is the separate Structure Viewer panel, so the two can be placed apart. Fixed-size rows so values changing never move the layout. */
export const unitDesignPanel: PanelDef = {
  id: "actuator.design",
  title: "構造 / Structure",
  slot: "own", maxInstances: 1, minSize: { w: 320, h: 200 },
  mount(container, api) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api);
    // The base's number rows (same look and behaviour as the Inspector: drag, type, default value and ↺). Provenance = the small mark at the right end (orange "!" = no source / estimate).
    const W = domWidgets(), rows = new Map<string, DomWidget<NumberRowOpts>>(), dflt = new UnitDesignController(api).defaults();
    const tagOf = (f: DesignField) => ({ text: f.prov === "sourced" ? "✓" : "!", tone: (f.prov === "sourced" ? "ok" : "warn") as "ok" | "warn", title: `${provLabel(f.prov)}: ${f.source}` });
    const v0 = ctl.values();
    for (const f of designFields) {
      const digits = f.step >= 1 ? 0 : f.step >= 0.1 ? 1 : 2;
      const r = W.domNumberRow?.({ label: `${f.ja} / ${f.en}`, value: v0[f.key], unit: f.unit, digits, min: f.min, max: f.max, step: f.step, defaultValue: dflt[f.key], tag: tagOf(f), testId: `design-${f.key}`, onCommit: (x) => { ctl.set(f.key, x); } });
      if (!r) continue; host.appendChild(r.el); rows.set(f.key, r);
    }
    const refresh = () => { const v = ctl.values(); for (const [k, r] of rows) r.update({ value: v[k] }); };
    refresh();
    const off = api.on(() => refresh());
    return () => off();
  },
};

/** Structure Viewer: the picture of the unit for the design values (centre line when the first wire is fully driven, to scale), with its main dimensions. It reads the same node as the Structure panel, so a changed number shows here at once. */
export const unitDesignViewPanel: PanelDef = {
  id: "actuator.designview",
  title: "構造図 / Design View",
  slot: "own", maxInstances: 1, minSize: { w: 200, h: 200 },
  mount(container, api) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api), NS = "http://www.w3.org/2000/svg";
    const svg = doc.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 200 252"); svg.style.width = "100%"; svg.style.height = "100%"; svg.style.minHeight = "200px"; host.appendChild(svg);
    const el = (tag: string, a: Record<string, string>) => { const e = doc.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const text = (x: number, y: number, t: string, anchor = "start") => { const e = el("text", { x: String(x), y: String(y), "font-size": "9", fill: "currentColor", "text-anchor": anchor }); e.textContent = t; return e; };
    const refresh = () => {
      const v = ctl.values(), { line: pts } = ctl.preview(1), top = Math.max(1, ...pts.map((p) => p[2])), s = 170 / Math.max(top, 1);
      svg.textContent = "";
      svg.appendChild(el("line", { x1: "40", y1: "200", x2: "160", y2: "200", stroke: "#666", "stroke-width": "1" }));
      const poly = pts.map((p) => `${100 + p[0] * s},${200 - p[2] * s}`).join(" ");
      // centre line (no bend) and the mirror image of this maximum bend (the other side), both dashed
      svg.appendChild(el("line", { x1: "100", y1: "200", x2: "100", y2: String(200 - top * s), stroke: "currentColor", "stroke-width": "1", "stroke-dasharray": "4 3", "stroke-opacity": "0.7" }));
      svg.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": "1.2", "stroke-dasharray": "2 3", "stroke-opacity": "0.45", points: pts.map((p) => `${100 - p[0] * s},${200 - p[2] * s}`).join(" ") }));
      svg.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": String(Math.max(2, v.diaMm * s)), "stroke-opacity": "0.22", "stroke-linecap": "round", points: poly }));
      svg.appendChild(el("polyline", { fill: "none", stroke: "currentColor", "stroke-width": "1.5", points: poly }));
      const n = Math.round(v.segments);
      svg.appendChild(text(6, 14, `${n} 節 · 長さ ${v.segLenMm.toFixed(0)} mm · ⌀ ${v.diaMm.toFixed(1)} mm / ${n} seg · L ${v.segLenMm.toFixed(0)} mm · ⌀ ${v.diaMm.toFixed(1)} mm`));
      svg.appendChild(text(6, 242, "┄ 中心線（曲げ 0） · ⋯ 反対側の最大 / ┄ centre line (no bend) · ⋯ max on the other side"));
      svg.appendChild(text(6, 228, `1 本を最大に駆動した曲げ（${v.maxMm.toFixed(1)} mm/節） / one wire at full drive (${v.maxMm.toFixed(1)} mm per segment)`));
    };
    refresh();
    const off = api.on(() => refresh());
    return () => off();
  },
};
