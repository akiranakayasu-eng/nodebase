// Every number the herd brain uses carries its source status. A value without a source is shown as "no source" (出典なし) and is never presented as measured.
// 脳が使う数値には出典の状態を付ける。出典のない値は「出典なし」と表示し、実測のように見せない（絶対ルール 12/20: 予想で作らない）。
/** single-source: the exact value is printed in one source (not yet cross-checked with a second => NOT "verified").
 *  range-only: the value lies inside the range that source explored; the exact value was chosen here.
 *  unsourced: no source at all. */
export type SourceStatus = "single-source" | "range-only" | "unsourced";
export interface ParamInfo { name: string; default: number; unit: string; status: SourceStatus; source: string; note: string; range?: [number, number] }

const COUZIN = "Couzin, Krause, James, Ruxton, Franks (2002) J. Theor. Biol. 218:1-11, doi:10.1006/jtbi.2002.3065";
const T1 = `${COUZIN}, Table 1 (read from the paper PDF 12/20)`;
const U = "出典なし / no source (design parameter chosen for this app)";

/** Structure and Table 1 of Couzin 2002 (one source, read 12/20). Table 1 lists the RANGES explored, not recommended defaults. */
export const PARAM_INFO: ParamInfo[] = [
  { name: "zor", default: 1, unit: "body length", status: "single-source", source: T1, note: "zone of repulsion r_r = 1 unit (unit = characteristic body length)" },
  { name: "zoo", default: 4, unit: "body length", status: "range-only", range: [0, 15], source: T1, note: "zone of orientation width Δr_o, explored 0-15 units; 4 chosen here" },
  { name: "zoa", default: 8, unit: "body length", status: "range-only", range: [0, 15], source: T1, note: "zone of attraction width Δr_a, explored 0-15 units; 8 chosen here" },
  { name: "blindDeg", default: 90, unit: "deg", status: "range-only", range: [0, 160], source: T1, note: "blind cone = 360 - α; α explored 200-360 deg => blind 0-160; 90 (α=270) chosen here" },
  { name: "speed", default: 3, unit: "body length/s", status: "range-only", range: [1, 5], source: T1, note: "s explored 1-5 units/s; 3 chosen here" },
  { name: "turnDegS", default: 90, unit: "deg/s", status: "range-only", range: [10, 100], source: T1, note: "θ explored 10-100 deg/s; 90 chosen here" },
  { name: "sensRange", default: 0.3, unit: "world", status: "unsourced", source: U, note: "mean perception radius of viewers; per-individual spread by `sensSpread` (design of 11/27)" },
  { name: "sensSpread", default: 0.5, unit: "ratio", status: "unsourced", source: U, note: "individual difference of sensitivity" },
  { name: "attackS", default: 0.2, unit: "s", status: "unsourced", source: U, note: "mood rise time constant" },
  { name: "releaseS", default: 2, unit: "s", status: "unsourced", source: U, note: "mood fall time constant (slow recovery)" },
  { name: "contagion", default: 0.5, unit: "ratio", status: "unsourced", source: U, note: "how much a neighbour's mood raises mine (wave-like spread)" },
  { name: "friendly", default: 0.3, unit: "ratio", status: "unsourced", source: U, note: "share of individuals that approach instead of retreat" },
  { name: "ignore", default: 0.1, unit: "ratio", status: "unsourced", source: U, note: "share of individuals that ignore viewers" },
];
export const paramInfo = (name: string): ParamInfo | undefined => PARAM_INFO.find((p) => p.name === name);
/** Labels to show next to a value: sourced values show their source, the rest show "出典なし". */
export const provenanceLabel = (name: string): string => { const p = paramInfo(name); if (!p || p.status === "unsourced") return "出典なし / no source"; return p.status === "single-source" ? "単一出典・未検証 / single source, unverified: Couzin 2002 Table 1" : "範囲のみ出典・値は仮 / range from Couzin 2002 Table 1, value chosen here"; };
export const unsourcedParams = (): string[] => PARAM_INFO.filter((p) => p.status === "unsourced").map((p) => p.name);
