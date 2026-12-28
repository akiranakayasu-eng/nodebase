// The Overlays menu's "Defaults" button: which rows differ from the defaults, and so what pressing it changes.
// Pure, so the rule is tested without a DOM. Rows the menu does not have are ignored.
export interface OverlayDefaults { on?: Record<string, boolean>; values?: Record<string, number>; /** Colour rows: "#rrggbb", or null for the row's own default look. */ colors?: Record<string, string | null> }
export interface OverlayDefaultsDiff { on: Record<string, boolean>; values: Record<string, number>; colors: Record<string, string | null>; any: boolean }

/** A colour as the colour rows keep it: "#rrggbb" in lower case, or null when the text is not a colour (the 3-digit short form is widened). */
export function overlayColor(s: unknown): string | null {
  if (typeof s !== "string") return null; const t = s.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  if (/^#[0-9a-f]{3}$/.test(t)) return "#" + [...t.slice(1)].map((c) => c + c).join("");
  return null;
}

export function overlayDefaultsDiff(on: Record<string, boolean>, values: Record<string, number>, d: OverlayDefaults, colors: Record<string, string | null> = {}): OverlayDefaultsDiff {
  const o: Record<string, boolean> = {}, v: Record<string, number> = {}, c: Record<string, string | null> = {};
  for (const [k, x] of Object.entries(d.colors ?? {})) if (k in colors && overlayColor(colors[k]) !== overlayColor(x)) c[k] = x;
  for (const [k, x] of Object.entries(d.on ?? {})) if (k in on && on[k] !== x) o[k] = x;
  for (const [k, x] of Object.entries(d.values ?? {})) if (k in values && values[k] !== x) v[k] = x;
  return { on: o, values: v, colors: c, any: Object.keys(o).length + Object.keys(v).length + Object.keys(c).length > 0 };
}

/** How tall an overlay list may be so that all of it can be reached: from its top to the bottom of what clips it, less a margin; never
 *  less than a few rows (then it scrolls inside). */
export function overlayMenuRoom(top: number, clipBottom: number, margin: number, least = 96): number { return Math.max(least, Math.floor(clipBottom - top - margin)); }

/** Where a sub-menu's top goes: level with its row, moved up when its rows would not fit above `bottom`, never above the menu's own top. */
export function overlaySubTop(rowTop: number, wantHeight: number, menuTop: number, bottom: number): number { return Math.max(menuTop, Math.min(rowTop, bottom - wantHeight)); }

/** The switches after one row of a radio set was pressed. */
export function overlayRadio(items: { id: string; radio?: string }[], on: Record<string, boolean>, id: string): Record<string, boolean> {
  const set = items.find((i) => i.id === id)?.radio; return { ...on, ...Object.fromEntries(items.filter((i) => i.radio && i.radio === set).map((i) => [i.id, i.id === id])) };
}
