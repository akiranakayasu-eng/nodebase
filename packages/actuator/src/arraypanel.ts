// Array: how many tentacles, in how many columns, how much they differ, and the travelling wave (period, wavelength, direction).
// One place for values that three nodes must share (the swarm and the two wave nodes use the same places, so count / cols must agree): one edit changes them all at once.
// Array panel: the count, columns and variation of the swarm and the wave of the show, set in one place.
import type { PanelApi, PanelDef } from "../../core/src";
import { numberRow } from "./widgets";

type El = { style: Record<string, string>; textContent: string | null; appendChild(c: unknown): unknown; ownerDocument: { createElement(t: string): El } };
const SHARED = ["swarm", "swarm.wave", "swarm.wave2"];
// [param, label, unit, min, max, step, digits, default, nodes that carry it]
const ROWS: [string, string, string, number, number, number, number, number, string[]][] = [
  ["count", "本数 / Count", "本", 1, 4000, 1, 0, 1500, SHARED],
  ["cols", "列 / Columns", "", 1, 200, 1, 0, 40, SHARED],
  ["variation", "ばらつき / Variation", "", 0, 1, 0.01, 2, 0.15, ["swarm"]],
  ["periodS", "波の周期 / Wave period", "s", 0.5, 20, 0.1, 1, 4, ["swarm.wave"]],
  ["wavelength", "波長 / Wavelength", "", 0.02, 5, 0.02, 2, 0.6, ["swarm.wave"]],
  ["angleDeg", "波の向き / Wave direction", "°", -360, 360, 1, 0, 30, ["swarm.wave"]],
];

export const arrayPanel: PanelDef = {
  id: "actuator.array",
  title: "配列 / Array",
  slot: "own", maxInstances: 1, minSize: { w: 220, h: 160 },
  mount(container, api: PanelApi) {
    const host = container as unknown as El, doc = host.ownerDocument;
    const wrap = doc.createElement("div"); wrap.style.padding = "6px"; host.appendChild(wrap);
    const note = doc.createElement("div"); note.style.fontSize = "11px"; note.style.color = "#888"; note.style.minHeight = "28px"; note.textContent = "本数・列は群と 2 つの波ノードを一度に変えます。波の値は 1 つ目の波に効きます。 / Count and columns change the swarm and both wave nodes at once; the wave values drive the first wave."; wrap.appendChild(note);
    const nodes = () => api.getGraph().nodes;
    const read = (name: string, ids: string[]): number | null => { const n = nodes().find((x) => x.id === ids[0]); const v = (n?.params as Record<string, number> | undefined)?.[name]; return typeof v === "number" ? v : null; };
    const rows = ROWS.map(([name, label, unit, min, max, step, digits, def, ids]) => {
      const r = numberRow({ label, value: read(name, ids) ?? def, unit, min, max, step, digits, defaultValue: def, testId: `array-${name}`, onCommit: (x) => { for (const id of ids) if (nodes().some((n) => n.id === id)) api.send({ type: "setParam", node: id, key: name, value: x }); } });
      wrap.appendChild(r.el); return { r, name, ids };
    });
    const off = api.on(() => { for (const x of rows) { const v = read(x.name, x.ids); if (v !== null) x.r.set(v); } });
    return () => { off(); };
  },
};
