// 構造設計パネル: 1 本のユニット（触手・指）の構造を決める。節の数・長さ・直径・線の本数・曲げ量。
// どのアプリでも同じパネルを使う。編集先は、対象の型（既定 actuator.swarm）のノードのパラメータ。基盤はアプリ名を知らない。
// Structure design panel for ONE unit: segments, segment length, diameter, wire count, bend. Edits the params of the node of the given type (default actuator.swarm).
import type { PanelApi, PanelDef } from "../../core/src";
import { unitCenterline } from "./unitgeom";
import { defaultUnitDef, type UnitDef } from "./unit";

export interface DesignField { key: string; ja: string; en: string; min: number; max: number; step: number; unit?: string }
export const designFields: DesignField[] = [
  { key: "segments", ja: "節の数", en: "Segments", min: 1, max: 3, step: 1 },
  { key: "segLenMm", ja: "1 節の長さ", en: "Segment length", min: 5, max: 300, step: 1, unit: "mm" },
  { key: "diaMm", ja: "直径", en: "Diameter", min: 1, max: 30, step: 0.5, unit: "mm" },
  { key: "wireCount", ja: "SMA の本数", en: "SMA wires", min: 2, max: 8, step: 1 },
  { key: "maxMm", ja: "1 節の曲げ量（仮）", en: "Bend per segment (provisional)", min: 0, max: 100, step: 0.5, unit: "mm" },
];
const clamp = (f: DesignField, v: number) => Math.max(f.min, Math.min(f.max, f.step >= 1 ? Math.round(v) : v));

/** DOM-free logic (testable): reads the target node's params and sets one field. */
export class UnitDesignController {
  constructor(private api: PanelApi, private nodeType = "actuator.swarm") {}
  /** The design target: the single unit (node "unit") when present, else the first node of the type. */
  nodeId(): string | null { const ns = this.api.getGraph().nodes; return (ns.find((n) => n.id === "unit" && n.type === this.nodeType) ?? ns.find((n) => n.type === this.nodeType))?.id ?? null; }
  values(): Record<string, number> {
    const n = this.api.getGraph().nodes.find((x) => x.id === this.nodeId()), out: Record<string, number> = {};
    for (const f of designFields) out[f.key] = Number((n?.params as Record<string, unknown> | undefined)?.[f.key] ?? (f.key === "segLenMm" ? 110 : f.key === "diaMm" ? 5 : f.key === "wireCount" ? 4 : (defaultUnitDef as unknown as Record<string, number>)[f.key] ?? 1));
    return out;
  }
  set(key: string, value: number): boolean {
    const f = designFields.find((x) => x.key === key), id = this.nodeId(); if (!f || !id || !Number.isFinite(value)) return false;
    const v = clamp(f, value);
    this.api.send({ type: "setParam", node: id, key, value: v });
    // The physical unit definition (length, diameter, wires, bend) is shared: the other nodes of this type (the thousands) follow. The segment count stays per node.
    if (key !== "segments") for (const n of this.api.getGraph().nodes) if (n.type === this.nodeType && n.id !== id) this.api.send({ type: "setParam", node: n.id, key, value: v });
    return true;
  }
  /** The shape for the preview: a unit def from the values, and the centre line when a given wire of the first segment is driven. */
  preview(drive = 1): { def: UnitDef; line: [number, number, number][] } {
    const v = this.values(), wc = Math.round(v.wireCount), def: UnitDef = { ...defaultUnitDef, segments: Math.round(v.segments), maxMm: v.maxMm, segLenMm: v.segLenMm, diaMm: v.diaMm, ...(wc === 4 ? {} : { wires: Array.from({ length: wc }, (_, k) => (360 * k) / wc) }) };
    const x = new Array(def.segments * wc).fill(0); x[0] = drive;
    return { def, line: unitCenterline(def, x) };
  }
}

interface El { textContent: string | null; style: Record<string, string>; className?: string; value?: string; type?: string; appendChild(c: unknown): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void }
interface Host extends El { ownerDocument: { createElement(tag: string): El; createElementNS(ns: string, tag: string): El } }

/** Design panel (slot "side"). Fixed-size rows so values changing never move the layout. */
export const unitDesignPanel: PanelDef = {
  id: "actuator.design",
  title: "構造 / Structure",
  slot: "side", maxInstances: 1, minSize: { w: 220, h: 160 },
  mount(container, api) {
    const host = container as unknown as Host, doc = host.ownerDocument, ctl = new UnitDesignController(api);
    const inputs = new Map<string, El>();
    for (const f of designFields) {
      const row = doc.createElement("label"); row.style.display = "grid"; row.style.gridTemplateColumns = "1fr 72px 32px"; row.style.gap = "6px"; row.style.alignItems = "center"; host.appendChild(row);
      const name = doc.createElement("span"); name.textContent = `${f.ja} / ${f.en}`; row.appendChild(name);
      const inp = doc.createElement("input"); inp.type = "number"; inp.setAttribute("data-testid", `design-${f.key}`); inp.setAttribute("min", String(f.min)); inp.setAttribute("max", String(f.max)); inp.setAttribute("step", String(f.step)); inp.style.width = "72px"; row.appendChild(inp);
      const u = doc.createElement("span"); u.textContent = f.unit ?? ""; row.appendChild(u);
      inp.addEventListener("change", () => { ctl.set(f.key, Number(inp.value)); });
      inputs.set(f.key, inp);
    }
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 200 140"); svg.style.width = "100%"; svg.style.height = "140px"; host.appendChild(svg);
    const line = doc.createElementNS("http://www.w3.org/2000/svg", "polyline"); line.setAttribute("fill", "none"); line.setAttribute("stroke", "currentColor"); line.setAttribute("stroke-width", "2"); svg.appendChild(line);
    const refresh = () => {
      const v = ctl.values(); for (const [k, el] of inputs) if (String(el.value) !== String(v[k])) el.value = String(v[k]);
      const { line: pts } = ctl.preview(1), top = pts[pts.length - 1][2] || 1, s = 120 / Math.max(top, 1);
      line.setAttribute("points", pts.map((p) => `${100 + p[0] * s},${130 - p[2] * s}`).join(" "));
    };
    refresh();
    const off = api.on(() => refresh());
    return () => off();
  },
};
