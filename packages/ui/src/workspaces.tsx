// Workspaces: named panel arrangements for working modes (like Blender's workspaces). An app registers its modes (id, names, which panels where);
// the bar in the Header switches between them and the arrangement the user made in each mode is remembered. Neutral: no app names;
// the app's id only keys the storage. The layout JSON is applied by the layout host (app-kit), which validates it through ui-core.
import { useSyncExternalStore } from "react";
import { SubTabs } from "./SubTabs";
import { tr } from "./i18n";

/** Panel kinds of each region. `main` is the big centre area; the others are tab groups around it. Kinds are the panel ids (library, canvas, inspector, scope, or a plugin's own id). */
export interface WorkspaceAreas { main: string[]; left?: string[]; right?: string[]; top?: string[]; bottom?: string[]; leftRatio?: number; rightRatio?: number; topRatio?: number; bottomRatio?: number }
export interface WorkspaceDef {
  id: string; ja: string; en: string;
  /** A short explanation of this mode, shown as the tooltip of its mode-switch button (e.g. Show: "edit and try", Setup: "place and wire"). */
  hint?: { ja: string; en: string };
  /** Simple arrangement by regions … */
  areas?: WorkspaceAreas;
  /** … or a ui-core layout JSON (version 2) written by hand. One of the two is needed. */
  layout?: unknown;
  /** Panel kinds this mode may leave out even though the app normally requires them (e.g. "canvas" in a mode that has no graph view). */
  without?: string[];
  /** Accent colour of this mode (a CSS colour). The mode switch underline, tab underlines and a thin line at the window top use it. Leave out to keep the app's normal accent (the thin line is then not drawn). */
  accent?: string;
  /** Panel kinds that belong to this mode only (e.g. an input panel of a show mode). Other modes do not offer them in the panel-kind menu; a tab already placed stays. Several modes may name the same kind. */
  panels?: string[];
  /** Not offered in the mode switch of the Header (a variant of another mode, e.g. the same mode with more views). It is still selected with selectWorkspace (a command, a key). */
  hidden?: boolean;
  /** This is the same mode in another arrangement (the id of the mode, e.g. with more views): the mode switch shows that mode as chosen and adds
   *  nothing, so it keeps its place; pressing the mode there goes back to the variant used last in it. */
  variantOf?: string;
}
export const WORKSPACE_EVENT = "nodebase:workspace";
/** Sent after registerWorkspaces so the layout host refreshes which kinds each mode offers. */
export const WORKSPACES_REGISTERED_EVENT = "nodebase:workspaces-registered";

/** ui-core `poll` expression that offers `kind` only in the modes whose `panels` name it; null when no mode claims it. `norm` maps a panel id to its kind id. */
export function modeKindPoll(kind: string, list: WorkspaceDef[], norm: (id: string) => string = (x) => x): unknown | null {
  const ids = list.filter((d) => (d.panels ?? []).some((p) => norm(p) === kind)).map((d) => d.id);
  if (!ids.length) return null;
  const eqs = ids.map((id) => ({ eq: ["workspace", id] }));
  return eqs.length === 1 ? eqs[0] : { any: eqs };
}

interface Persist { active: string; layouts: Record<string, unknown>; /** Of a mode with variants: the one used last. */ used?: Record<string, string> }
let appKey = "default", defs: WorkspaceDef[] = [], st: Persist = { active: "", layouts: {} }, ver = 0;
const subs = new Set<() => void>();
const store = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const persist = () => { try { store()?.setItem(`nodebase.workspaces.${appKey}`, JSON.stringify(st)); } catch { /* full or private mode: keep in memory */ } };
const emit = () => { ver++; subs.forEach((f) => f()); };

/** Register the modes of an app (replaces earlier ones). The first one is the default. `appId` only keys the saved arrangements. */
export function registerWorkspaces(appId: string, list: WorkspaceDef[], opts: { initial?: string } = {}): void {
  appKey = appId; defs = list.filter((d) => d && d.id && (d.areas || d.layout));
  let loaded: Persist = { active: "", layouts: {} };
  try { const raw = store()?.getItem(`nodebase.workspaces.${appKey}`); if (raw) { const s = JSON.parse(raw); if (s && typeof s === "object") loaded = { active: String(s.active ?? ""), layouts: s.layouts && typeof s.layouts === "object" ? s.layouts : {}, used: s.used && typeof s.used === "object" ? s.used : {} }; } } catch { /* unreadable: start fresh */ }
  st = { active: defs.some((d) => d.id === loaded.active) ? loaded.active : (opts.initial && defs.some((d) => d.id === opts.initial) ? opts.initial : defs[0]?.id ?? ""), layouts: Object.fromEntries(Object.entries(loaded.layouts).filter(([k]) => defs.some((d) => d.id === k))), used: Object.fromEntries(Object.entries(loaded.used ?? {}).filter(([m, v]) => defs.some((d) => d.id === v && (v === m || d.variantOf === m)))) };
  emit();
  try { window.dispatchEvent(new Event(WORKSPACES_REGISTERED_EVENT)); } catch { /* no window */ }
}
export const getWorkspaces = (): WorkspaceDef[] => defs;
export const activeWorkspace = (): string => st.active;
export const workspaceDef = (id: string): WorkspaceDef | undefined => defs.find((d) => d.id === id);
/** The arrangement the user left in this mode, if any. */
export const storedWorkspaceLayout = (id: string): unknown | undefined => st.layouts[id];
/** Remember the arrangement of the active mode (called by the layout host on every change). */
export function rememberWorkspaceLayout(layout: unknown, id = st.active): void { if (!id || !defs.some((d) => d.id === id)) return; st.layouts[id] = layout; persist(); }
/** Back to the registered arrangement of a mode. */
export function resetWorkspace(id = st.active): void { delete st.layouts[id]; persist(); window.dispatchEvent(new CustomEvent(WORKSPACE_EVENT, { detail: { id, reset: true } })); }
/** The mode a workspace belongs to: itself, or the one it is a variant of. */
export const modeOf = (id: string): string => defs.find((d) => d.id === id)?.variantOf ?? id;
/** The workspace a press on a mode opens: the variant used last in it. */
export const lastOfMode = (mode: string): string => { const v = st.used?.[mode]; return v && defs.some((d) => d.id === v) ? v : mode; };
/** Switch mode. The layout host listens to WORKSPACE_EVENT and shows the arrangement. */
export function selectWorkspace(id: string): void {
  if (!defs.some((d) => d.id === id)) return;
  const mode = modeOf(id); if (defs.some((d) => d.variantOf === mode)) st.used = { ...st.used, [mode]: id };
  if (id !== st.active) { st.active = id; persist(); emit(); }
  window.dispatchEvent(new CustomEvent(WORKSPACE_EVENT, { detail: { id } }));
}
export function useWorkspaces(): { list: WorkspaceDef[]; active: string } {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver, () => ver);
  return { list: defs, active: st.active };
}

/** The mode switch for the Header. Draws nothing when the app registered no modes (so apps without modes are unchanged). Fixed height; a mode's name never changes width when selected. */
export function WorkspaceBar({ look = "segment", caption }: { look?: "tabs" | "segment" | "pill"; caption?: boolean } = {}) {
  const { list: all, active } = useWorkspaces(); const shown = modeOf(active), list = all.filter((d) => !d.variantOf && (!d.hidden || d.id === active));
  if (list.length < 2) return null;
  return <div data-testid="workspace-bar-wrap" style={{ display: "inline-flex", alignItems: "center", minWidth: 0, maxWidth: "100%", ...(caption ? { borderInline: "var(--nb-border-w) solid var(--nb-line)", paddingInline: "var(--nb-space-2)" } : {}) }}>
    {caption && <span aria-hidden="true" style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", textTransform: "uppercase", letterSpacing: "0.06em", marginRight: "var(--nb-space-1)", whiteSpace: "nowrap" }}>{tr("モード", "Mode")}</span>}
    <SubTabs look={look} key={list.map((d) => `${d.id}:${d.ja}:${d.en}:${d.hint?.ja ?? ""}:${d.hint?.en ?? ""}`).join("|")} testId="workspace-bar" ariaLabel="Workspace" tabs={list.map((d) => ({ id: d.id, ja: d.ja, en: d.en, ...(d.hint ? { hint: d.hint } : {}) }))} value={shown} onChange={(id) => selectWorkspace(lastOfMode(id))} />
  </div>;
}

// A plugin can register its modes without importing this module: window.nodebaseWorkspaces.register(appId, defs).
if (typeof window !== "undefined") (window as unknown as { nodebaseWorkspaces?: unknown }).nodebaseWorkspaces = { register: registerWorkspaces, select: selectWorkspace, reset: resetWorkspace, active: activeWorkspace, list: () => defs.map((d) => d.id) };
