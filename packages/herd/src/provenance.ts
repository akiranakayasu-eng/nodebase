// Every number the herd brain uses carries its source status. A value without a source is shown as "no source" (出典なし) and is never presented as measured.
// 脳が使う数値には出典の状態を付ける。出典のない値は「出典なし」と表示し、実測のように見せない（絶対ルール 12/20: 予想で作らない）。
export type SourceStatus = "structure-sourced" | "unsourced";
export interface ParamInfo { name: string; default: number; unit: string; status: SourceStatus; source: string; note: string }

const COUZIN = "Couzin, Krause, James, Ruxton, Franks (2002) J. Theor. Biol. 218:1-11, doi:10.1006/jtbi.2002.3065";
const U = "出典なし / no source (design parameter chosen for this app)";

/** Structure follows the cited model (zone priority: repulsion > orientation+attraction; blind volume behind). Numbers are NOT taken from the paper (not verified here) => unsourced. */
export const PARAM_INFO: ParamInfo[] = [
  { name: "zor", default: 1, unit: "body length", status: "unsourced", source: U, note: `zone of repulsion; the zone STRUCTURE is from ${COUZIN}, the radius value is not verified` },
  { name: "zoo", default: 4, unit: "body length", status: "unsourced", source: U, note: "zone of orientation width (structure: Couzin 2002)" },
  { name: "zoa", default: 8, unit: "body length", status: "unsourced", source: U, note: "zone of attraction width (structure: Couzin 2002)" },
  { name: "blindDeg", default: 90, unit: "deg", status: "unsourced", source: U, note: "blind cone behind the body, 360 - field of perception (structure: Couzin 2002)" },
  { name: "speed", default: 0.5, unit: "world/s", status: "unsourced", source: U, note: "cruise speed of free individuals" },
  { name: "turnDegS", default: 90, unit: "deg/s", status: "unsourced", source: U, note: "max turning rate" },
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
export const provenanceLabel = (name: string): string => { const p = paramInfo(name); return !p ? "出典なし / no source" : p.status === "unsourced" ? "出典なし / no source" : p.source; };
export const unsourcedParams = (): string[] => PARAM_INFO.filter((p) => p.status === "unsourced").map((p) => p.name);
