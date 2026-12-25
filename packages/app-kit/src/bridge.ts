// アプリ側の薄い橋: nodebase の PanelDef を、ui-core の登録表とホスト用パネル表に写す。
// nodebase も ui-core も import しない（型はこの場で構造的に宣言）。docs: ui-core の docs/spec/embedding.md 2 節。
// Thin app-side bridge: maps nodebase PanelDefs to ui-core's panel registry and host panel table.
// It imports neither package (types are declared structurally here).
import type { PanelDef, PanelApi, Graph } from "../../core/src";

/** ui-core kinds are lowercase letters, digits, hyphen, dot and underscore, starting with a letter or digit. */
export const kindOf = (id: string): string => id.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "");

export interface UiCorePanelDef { icon?: string; kind: string; title: string; minSize: { w: number; h: number }; minInstances: number; maxInstances: number | null; regions: string[]; poll: string | null; fixed?: boolean; pin?: boolean }
export interface HostPanel { title: string; icon?: string; actions?(ctx: { kind: string; area: string }): { id: string; icon: string; ja: string; en: string; run(): void; disabled?: boolean; why?: string; pressed?: boolean }[]; tabNote?(ctx: { kind: string; area: string }): string; tabNoteChars?: number; mount(container: unknown, ctx: { kind: string; area: string; tabId?: string | null }): () => void }

/** ui-core registration list. `overrides` lets the app decide minSize / instance limits per kind (default: 1 instance, 160x120). */
export function toUiCoreRegistry(panels: Map<string, PanelDef>, overrides: Record<string, Partial<UiCorePanelDef>> = {}): UiCorePanelDef[] {
  return [...panels.values()].map((p) => ({ kind: kindOf(p.id), title: p.title, minSize: p.minSize ?? { w: 160, h: 120 }, minInstances: p.minInstances ?? 0, maxInstances: p.maxInstances === undefined ? 1 : p.maxInstances, regions: p.regions ?? ["body"], poll: p.poll ?? null, ...(p.icon ? { icon: p.icon } : {}), ...overrides[kindOf(p.id)] ?? overrides[p.id] }));
}

/** Host panel table: kind -> { title, mount }. Each mount gets its own PanelApi from `apiFor`; the previous instance is disposed first by the renderer. */
export function toHostPanels(panels: Map<string, PanelDef>, apiFor: (kind: string, area: string) => PanelApi): Map<string, HostPanel> {
  return new Map([...panels.values()].map((p) => [kindOf(p.id), { title: p.title, icon: p.icon, ...(p.actions ? { actions: () => p.actions!() } : {}), ...(p.tabNote ? { tabNote: () => p.tabNote!(), tabNoteChars: p.tabNoteChars ?? 24 } : {}), mount: (container, ctx) => p.mount(container, apiFor(ctx.kind, ctx.area), ctx.tabId ? { graphId: "main", tabId: ctx.tabId, state: {}, setState: () => {} } : undefined) }]));
}

/** The layout tree lives in the app's own field: app[appId].layout (on a Project, or on a v2 Graph). nodebase never interprets it. */
export function saveLayout(graph: { app?: Record<string, unknown> }, appId: string, layout: unknown): void {
  graph.app = { ...(graph.app ?? {}), [appId]: { ...((graph.app?.[appId] as object) ?? {}), layout } };
}
export function loadLayout(graph: { app?: Record<string, unknown> }, appId: string): unknown | undefined {
  return (graph.app?.[appId] as { layout?: unknown } | undefined)?.layout;
}

/** ui-core layout JSON (version 2: tabs are {id, kind}). Every Area needs tabs/active/collapsed or the core resets it as a bad shape. */
export interface UiCoreTab { id: string; kind: string }
export interface UiCoreArea { tabs: UiCoreTab[]; active: number; collapsed: boolean }
export type UiCoreNode = UiCoreArea | { axis: "h" | "v"; ratio: number; a: UiCoreNode; b: UiCoreNode };
export interface UiCoreLayout { version: 2; root: UiCoreNode }
const area = (kinds: string[]): UiCoreArea => ({ tabs: kinds.map((kind) => ({ id: `t-${kind}`, kind })), active: 0, collapsed: false });

/** Standard layout from the panels' `slot`: "side" panels become tabs of the right area, "bottom" a bottom area, "top" a top area; the first panel not in a slot is the main area. */
export function standardLayout(panels: Map<string, PanelDef>, main: string): UiCoreLayout {
  const bySlot = (s: string) => [...panels.values()].filter((p) => p.slot === s && p.id !== main).map((p) => kindOf(p.id));
  const side = bySlot("side"), bottom = bySlot("bottom"), top = bySlot("top");
  let center: UiCoreNode = area([kindOf(main)]);
  if (top.length) center = { axis: "v", ratio: 0.15, a: area(top), b: center };
  if (bottom.length) center = { axis: "v", ratio: 0.75, a: center, b: area(bottom) };
  const root: UiCoreNode = side.length ? { axis: "h", ratio: 0.7, a: center, b: area(side) } : center;
  return { version: 2, root };
}
