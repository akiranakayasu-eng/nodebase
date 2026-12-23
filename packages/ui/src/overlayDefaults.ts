// The Overlays menu's "Defaults" button: which rows differ from the defaults, and so what pressing it changes.
// Pure, so the rule is tested without a DOM. Rows the menu does not have are ignored.
export interface OverlayDefaults { on?: Record<string, boolean>; values?: Record<string, number> }
export interface OverlayDefaultsDiff { on: Record<string, boolean>; values: Record<string, number>; any: boolean }

export function overlayDefaultsDiff(on: Record<string, boolean>, values: Record<string, number>, d: OverlayDefaults): OverlayDefaultsDiff {
  const o: Record<string, boolean> = {}, v: Record<string, number> = {};
  for (const [k, x] of Object.entries(d.on ?? {})) if (k in on && on[k] !== x) o[k] = x;
  for (const [k, x] of Object.entries(d.values ?? {})) if (k in values && values[k] !== x) v[k] = x;
  return { on: o, values: v, any: Object.keys(o).length + Object.keys(v).length > 0 };
}
