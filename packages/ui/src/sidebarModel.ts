// The state of a Blender-style sidebar (N panel): open or hidden, width, which tab, which panels are folded. Pure, so the rules are tested without a DOM.
export const SIDEBAR_MIN = 200, SIDEBAR_MAX = 480, SIDEBAR_DEFAULT = 280;
export interface SidebarState { open: boolean; width: number; tab: string | null; folded: string[] }
export const sidebarDefaults = (): SidebarState => ({ open: false, width: SIDEBAR_DEFAULT, tab: null, folded: [] });
export const clampSidebarWidth = (w: number, room = Infinity): number => Math.round(Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, Number.isFinite(w) ? w : SIDEBAR_DEFAULT, Math.max(SIDEBAR_MIN, room))));
/** Folding as Blender does it: a click toggles one panel; Ctrl-click on a folded panel opens it and folds all the others; Ctrl-click on an open panel does the plain toggle. */
export function foldPanel(folded: readonly string[], id: string, all: readonly string[], ctrl = false): string[] {
  const isFolded = folded.includes(id);
  if (ctrl && isFolded) return all.filter((x) => x !== id);
  return isFolded ? folded.filter((x) => x !== id) : [...folded, id];
}
/** The tab to show: the wanted one if it exists, else the first (null when there is no tab). */
export const pickTab = (tabs: readonly string[], want: string | null): string | null => (want !== null && tabs.includes(want) ? want : tabs[0] ?? null);
/** The next tab for Ctrl + wheel (dir 1 = down), without wrapping. */
export function stepTab(tabs: readonly string[], cur: string | null, dir: 1 | -1): string | null { const i = cur === null ? 0 : tabs.indexOf(cur); return tabs[Math.max(0, Math.min(tabs.length - 1, (i < 0 ? 0 : i) + dir))] ?? null; }
export function readSidebar(text: string | null | undefined): SidebarState {
  const d = sidebarDefaults(); if (!text) return d;
  try { const j = JSON.parse(text); return { open: j.open === true, width: clampSidebarWidth(Number(j.width)), tab: typeof j.tab === "string" ? j.tab : null, folded: Array.isArray(j.folded) ? j.folded.filter((x: unknown) => typeof x === "string") : [] }; } catch { return d; }
}
export const writeSidebar = (s: SidebarState): string => JSON.stringify(s);
/** Panels of one tab in display order (`order` then registration order). */
export function panelsOfTab<T extends { tab: string; order?: number }>(panels: readonly T[], tab: string | null): T[] {
  return panels.map((p, i) => ({ p, i })).filter((x) => x.p.tab === tab).sort((a, b) => (a.p.order ?? 0) - (b.p.order ?? 0) || a.i - b.i).map((x) => x.p);
}
/** Tabs in order of their first panel's `order`, each once. */
export function tabsOf<T extends { tab: string; order?: number }>(panels: readonly T[]): string[] {
  const seen: string[] = []; for (const p of [...panels].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) if (!seen.includes(p.tab)) seen.push(p.tab); return seen;
}
