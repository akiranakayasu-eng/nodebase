// Layers: several players (cue list, timeline, chase, manual…) run at the same time and their values are stacked, bottom first.
// Brightness (intensity) keys follow HTP (the highest wins, scaled by the layer's opacity); everything else (colour, position, beam…) follows LTP
// (the layer above wins; with opacity < 1 it blends from what is below). Keys are "<fixture>.<attribute>"; which keys are intensity is decided by `isHtp`.
// App-neutral: it knows nothing about how a layer's values are made.
export type Values = Record<string, number>;
export interface Layer { id: string; name?: string; values: Values; /** 0..1, default 1 */ opacity?: number; enabled?: boolean }
/** Default: keys whose attribute is dim / dimmer / intensity / master are HTP. */
export const defaultIsHtp = (key: string): boolean => /(^|\.)(dim|dimmer|intensity|master)$/i.test(key);
export function mixLayers(layers: Layer[], isHtp: (key: string) => boolean = defaultIsHtp): Values {
  const out: Values = {};
  for (const l of layers) {
    if (l.enabled === false) continue; const o = Math.max(0, Math.min(1, l.opacity ?? 1));
    for (const [k, v] of Object.entries(l.values)) {
      if (!Number.isFinite(v)) continue;
      if (isHtp(k)) out[k] = Math.max(out[k] ?? 0, v * o);
      else out[k] = k in out ? out[k] + (v - out[k]) * o : v;
    }
  }
  return out;
}
