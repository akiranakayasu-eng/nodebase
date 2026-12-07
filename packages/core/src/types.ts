export type PortType = "number" | "vec2" | "vec3" | "color" | "bool" | "trigger" | "string" | "curve" | "bundle" | "slots";
/** A bundle of N channels. A scalar is a bundle of length 1. */
export type Bundle = Float32Array;

export const typeConversions: Record<string, (v: unknown) => unknown> = {
  "number->bundle": (v) => Float32Array.of(v as number),
  "bundle->number": (v) => (v as Bundle)[0] ?? 0,
  "bool->number": (v) => ((v as boolean) ? 1 : 0),
  "number->bool": (v) => (v as number) !== 0,
};

export function convert(from: PortType, to: PortType, v: unknown): unknown {
  if (from === to) return v;
  const f = typeConversions[`${from}->${to}`];
  if (!f) throw new Error(`no conversion ${from} -> ${to}`);
  return f(v);
}

/** Broadcast two bundles: length 1 expands to N; equal lengths pair up; otherwise error. */
export function broadcast(a: Bundle, b: Bundle): [Bundle, Bundle] {
  if (a.length === b.length) return [a, b];
  if (a.length === 1) return [new Float32Array(b.length).fill(a[0]), b];
  if (b.length === 1) return [a, new Float32Array(a.length).fill(b[0])];
  throw new Error(`cannot broadcast lengths ${a.length} and ${b.length}`);
}
