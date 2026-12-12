// アプリ側の薄い橋: nodebase の PanelDef を、ui-core の登録表とホスト用パネル表に写す。
// nodebase も ui-core も import しない（型はこの場で構造的に宣言）。docs: ui-core の docs/spec/embedding.md 2 節。
// Thin app-side bridge: maps nodebase PanelDefs to ui-core's panel registry and host panel table.
// It imports neither package (types are declared structurally here).
import type { PanelDef, PanelApi, Graph } from "../../packages/core/src";

export interface UiCorePanelDef { kind: string; title: string; minSize: { w: number; h: number }; minInstances: number; maxInstances: number | null; regions: string[]; poll: null }
export interface HostPanel { title: string; mount(container: unknown, ctx: { kind: string; area: string }): () => void }

/** ui-core registration list. `overrides` lets the app decide minSize / instance limits per kind (default: 1 instance, 160x120). */
export function toUiCoreRegistry(panels: Map<string, PanelDef>, overrides: Record<string, Partial<UiCorePanelDef>> = {}): UiCorePanelDef[] {
  return [...panels.values()].map((p) => ({ kind: p.id, title: p.title, minSize: { w: 160, h: 120 }, minInstances: 0, maxInstances: 1, regions: ["body"], poll: null, ...overrides[p.id] }));
}

/** Host panel table: kind -> { title, mount }. Each mount gets its own PanelApi from `apiFor`; the previous instance is disposed first by the renderer. */
export function toHostPanels(panels: Map<string, PanelDef>, apiFor: (kind: string, area: string) => PanelApi): Map<string, HostPanel> {
  return new Map([...panels.values()].map((p) => [p.id, { title: p.title, mount: (container, ctx) => p.mount(container, apiFor(ctx.kind, ctx.area)) }]));
}

/** The layout tree lives in the app's own field: graph.app[appId].layout. nodebase never interprets it. */
export function saveLayout(graph: Graph, appId: string, layout: unknown): void {
  graph.app = { ...(graph.app ?? {}), [appId]: { ...((graph.app?.[appId] as object) ?? {}), layout } };
}
export function loadLayout(graph: Graph, appId: string): unknown | undefined {
  return (graph.app?.[appId] as { layout?: unknown } | undefined)?.layout;
}
