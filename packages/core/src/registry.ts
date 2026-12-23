import type { PortType } from "./types";
export interface PortDef { name: string; type: PortType; default?: unknown }
export interface ParamDef { name: string; default: unknown; min?: number; max?: number; unit?: string;
  /** Shown inside the node by default (numbers and on/off switches only). If no param of a node is marked, its first two such params are shown. The user can change this per node in the Inspector. */
  primary?: boolean;
  /** Optional section name in the Inspector (e.g. "Timing"). Params without one go to "General". The Inspector shows section headers only when a node has two or more sections. */
  group?: string;
  /** Common key for multi-select: when several nodes are selected, params of the same kind with the same `shared` key (e.g. "mcp" on both "ring_mcp" and "little_mcp") are edited together. Without it the param name is the key. The plugin declares it; the base knows no app names. */
  shared?: string }
export interface EvalCtx {
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  state: Record<string, unknown>;
  params: Record<string, unknown>;
  time: number;
  dt: number;
  rng: () => number;
}
/** A small ready-made graph that shows how to use a node ("Canvas に追加" puts it on the canvas as one undo step). Ids are local; they are renamed on insert. */
export interface HelpExample { title: string; nodes: { id: string; type: string; pos: [number, number]; params?: Record<string, unknown> }[]; edges: { from: [string, string]; to: [string, string] }[] }
/** Help for a node type, like a Max help patch: what it is, what each port means, and example graphs. Texts are "日本語 / English". The app's plugin writes it next to the node definition. */
export interface NodeHelp { summary: string; ports?: Record<string, string>; notes?: string; examples?: HelpExample[] }
export interface NodeTypeDef {
  type: string;
  /** The name people see (Library, node heading, search), in both languages; the type id stays the identity. Default: the type id. */
  label?: { ja: string; en: string };
  /** A technical or scientific name shown on the node under its label (e.g. an anatomical term), in both languages.
   *  Its language is switched by a small 和/EN icon on the node, apart from the UI language; the choice is kept for all nodes. */
  term?: { ja: string; en: string };
  inputs(params: Record<string, unknown>): PortDef[];
  outputs(params: Record<string, unknown>): PortDef[];
  params: ParamDef[];
  /** true if the output depends on time (re-evaluated every tick) */
  timeDependent?: boolean;
  /** Where it sits in the Library tree, e.g. "Signal/Generators" (a plugin decides; default: the part of the type before the first dot). */
  category?: string;
  /** Free labels a node can have several of (e.g. "timing"); the Library can filter by them. */
  tags?: string[];
  /** Which family (kind of node) it belongs to: shown as the colour of the node's top band, an icon and a name, and used to filter the Library. Default: the first part of `category`. */
  family?: string;
  /** Description and example graphs shown in the Inspector. */
  help?: NodeHelp;
  evaluate(ctx: EvalCtx): void;
  /** Parameters that follow one another (e.g. the same pose given two ways): called when `key` is set to `value` through the undo history;
   *  returns the other parameters to set in the same undo step. Keep it pure; the base does not know what they mean. */
  linkParams?(key: string, value: unknown, params: Record<string, unknown>): Record<string, unknown> | void;
}
export interface PortTypeDef { name: string }
/** A family of nodes (e.g. "Math", "Time"). The app's plugin decides the names, colours and icons; the base only keeps a table of default colours. */
export interface FamilyDef { id: string; name?: string; /** A short glyph shown in front of the node's name (so the family is not told by colour alone). */ icon?: string; /** A CSS colour for the band; default: one of the base palette, by order of registration. */ color?: string }
/** What an IO adapter sees after every engine tick. */
export interface IOTickContext {
  /** Engine time in seconds. */
  time: number;
  /** The value a node output port holds now (undefined if the node or port does not exist). */
  output(nodeId: string, port: string): unknown;
  /** Send a structured-cloneable payload to this adapter's handler in the app's main process (`nodebaseIO.send(id, payload)` in the desktop shell). A no-op where there is no desktop shell. */
  send(payload: unknown): void;
}
/** An output / input adapter an app registers (a device or network output). The base knows nothing about what it does. */
export interface IODef {
  id: string;
  /** Called after every engine tick, in the renderer. An error here is reported and does not stop the engine. */
  onTick?(ctx: IOTickContext): void;
  /** Called when outputs must go quiet: Stop all, a mode change, the output panel switched OFF, the window closing, quitting. Send the "off" frames here (a device keeps its last value otherwise). An error here is reported and does not stop the other adapters. */
  onStop?(ctx: IOStopContext): void;
}
/** Why outputs are being stopped. */
export type StopReason = "stopAll" | "mode" | "output-off" | "close" | "quit";
/** What an IO adapter sees when outputs must stop. */
export interface IOStopContext { reason: StopReason; send(payload: unknown): void }
/** Messages a panel may send to the engine host. */
export type EngineMessage =
  /** `record: false` keeps the change out of the undo history (use it for values the app drives itself, e.g. from a timeline or an LFO). Default: recorded; a drag of one value is ONE undo step. */
  | { type: "setParam"; node: string; key: string; value: unknown; record?: boolean }
  | { type: "setMode"; mode: "sim" | "device" | "both" }
  | { type: "stopAll" }
  /** Silence outputs without stopping the engine (e.g. the output panel went OFF): runs every adapter's onStop. */
  | { type: "stopOutputs"; reason?: StopReason }
  | { type: "runJob"; job: string; args?: unknown }
  | { type: "cancelJob"; job: string };
/** Events the host pushes to panels. */
export type HostEvent =
  | { type: "graphChanged" }
  /** Every engine tick (44 Hz while running). Delivered only to listeners that ask for it: `api.on(fn, { tick: true })`, so ordinary panels are not redrawn 44 times a second. */
  | { type: "tick"; time: number }
  /** Outputs are being stopped (Stop all, mode change, output OFF, close, quit). Adapters' onStop has been / is being run. */
  | { type: "stop"; reason: StopReason }
  | { type: "mode"; mode: "sim" | "device" | "both" }
  | { type: "jobProgress"; job: string; progress: number; metrics?: Record<string, number> }
  | { type: "jobDone"; job: string; ok: boolean; result?: unknown }
  /** The node selection changed (in the Canvas, the Library, the Inspector or by a panel's `select`). */
  | { type: "selection"; nodes: string[] };
/** What the host gives a panel. The panel never touches the engine directly. */
export interface PanelApi {
  getGraph(): import("./graph").Graph;
  getOutput(node: string, port: string): unknown;
  send(msg: EngineMessage): void;
  /** Listen to host events. Pass `{ tick: true }` to also get the per-tick event (for panels that draw live values). */
  on(listener: (e: HostEvent) => void, options?: { tick?: boolean }): () => void;
  /** Select these nodes (as a click in the Canvas would). `reveal`: also move the Canvas so the first one is in the middle, keeping the zoom. A no-op in hosts without a selection. */
  select?(nodes: string[], options?: { reveal?: boolean }): void;
  /** The nodes selected now. */
  getSelection?(): string[];
}
/** A panel is mounted into a host-provided element and returns a dispose function. DOM-free types: `container` is unknown here; ui casts it to HTMLElement. */
/** Per-instance context a host gives a panel. The panel keeps its own view state in `state` (the host persists it); graphs are addressed by id. */
export interface PanelInstance {
  /** Which graph (document) this instance edits. Two instances of one kind may use different graphs. */
  graphId: string;
  /** Opaque per-instance state (view, selection, folds), saved by the host under app.<appId>.spaces[tabId]. */
  state: Record<string, unknown>;
  setState(patch: Record<string, unknown>): void;
  /** The layout tab this instance sits in (stable across reloads while the tab exists). A panel with maxInstances other than 1 can tell its copies apart by it. */
  tabId?: string;
}
/**
 * A screen part. Shape follows ui-core's panel registration (kind = id, title, icon, minSize, regions, min/maxInstances, poll),
 * so a host can register it without translation. `slot` is the pre-0.2 placement hint: still accepted for one version
 * (the default editor shows "side" panels in its inspector column), to be removed in 0.3.
 */
/** A button a panel shows at the right of its tab row (the host draws it). Names are given in both languages; the UI picks one. */
export interface PanelAction { id: string; icon: string; ja: string; en: string; run(): void; disabled?: boolean; why?: string; pressed?: boolean }
export interface PanelDef {
  /** Buttons for this panel's own operations (shown at the right of the tab row). */
  actions?(): PanelAction[];
  /** One short monospaced note drawn right after this panel's tab (e.g. app version / revision). Width is fixed to `tabNoteChars` characters so a changing text never moves anything. */
  tabNote?(): string;
  tabNoteChars?: number;
  id: string;
  title: string;
  icon?: string;
  minSize?: { w: number; h: number };
  regions?: string[];
  minInstances?: number;
  maxInstances?: number | null;
  /** Condition expression (ui-core keymap syntax) deciding whether the panel can be offered now; null/undefined = always. */
  poll?: string | null;
  /** Placement hint. "side" / "bottom" / "top": a tab in the editor's right column (default layout). "own": an independent panel of the host layout (ui-core area); in the default layout it falls back to a right-column tab. */
  slot?: "side" | "bottom" | "top" | "own";
  mount(container: unknown, api: PanelApi, instance?: PanelInstance): () => void;
}
export interface PluginHost {
  registerPortType(def: PortTypeDef): void;
  registerNodeType(def: NodeTypeDef): void;
  registerIO(def: IODef): void;
  registerPanel(def: PanelDef): void;
  registerFamily(def: FamilyDef): void;
  /** Decide which signal types may be connected (e.g. strict: same type only). Without it: same type or a built-in conversion. */
  setTypeRule(rule: (from: string, to: string) => boolean): void;
}
/** A plugin. `name`, `description` and `requires` are shown in Preferences → Plugins; `required` plugins cannot be switched off. */
export interface Plugin { id: string; version: string; /** Display name (defaults to the id). */ name?: string; description?: string; /** Ids of plugins this one needs (their nodes / ports are used). */ requires?: string[]; /** Cannot be switched off (the app does not work without it). */ required?: boolean; register(host: PluginHost): void }
/** What the registry knows about one plugin: metadata, whether it is loaded, and what it contributed. */
export interface PluginInfo { id: string; version: string; name: string; description: string; requires: string[]; required: boolean; enabled: boolean; /** Why it is not loaded: switched off, or a plugin it requires is off / missing. */ reason?: "off" | "requires"; missing?: string[]; nodes: string[]; panels: string[]; portTypes: string[]; ios: string[] }
/** Decide which plugins load: those not switched off whose requirements load. Order is kept. Pure. */
export function resolvePlugins(all: readonly Plugin[], off: readonly string[]): { load: Plugin[]; skipped: { plugin: Plugin; reason: "off" | "requires"; missing?: string[] }[] } {
  const offSet = new Set(off.filter((id) => !all.find((p) => p.id === id)?.required));
  const loaded = new Set(all.filter((p) => !offSet.has(p.id)).map((p) => p.id));
  for (let changed = true; changed;) { changed = false; for (const p of all) if (loaded.has(p.id) && (p.requires ?? []).some((r) => !loaded.has(r))) { loaded.delete(p.id); changed = true; } }
  return { load: all.filter((p) => loaded.has(p.id)), skipped: all.filter((p) => !loaded.has(p.id)).map((plugin) => offSet.has(plugin.id) ? { plugin, reason: "off" as const } : { plugin, reason: "requires" as const, missing: (plugin.requires ?? []).filter((r) => !loaded.has(r)) }) };
}
/** Plugins that stop working when `id` is switched off (directly or through another plugin). */
export function dependentsOf(all: readonly Plugin[], id: string): string[] {
  const out = new Set<string>([id]); for (let changed = true; changed;) { changed = false; for (const p of all) if (!out.has(p.id) && (p.requires ?? []).some((r) => out.has(r))) { out.add(p.id); changed = true; } }
  out.delete(id); return [...out];
}

export class Registry implements PluginHost {
  nodeTypes = new Map<string, NodeTypeDef>();
  portTypes = new Map<string, PortTypeDef>();
  ios = new Map<string, IODef>();
  panels = new Map<string, PanelDef>();
  families = new Map<string, FamilyDef>();
  /** An app (through a plugin) decides which signal types may be connected. Default: same type, or a built-in conversion exists. */
  typeRule?: (from: string, to: string) => boolean;
  registerPortType(d: PortTypeDef) { this.portTypes.set(d.name, d); }
  registerNodeType(d: NodeTypeDef) {
    if (this.nodeTypes.has(d.type)) throw new Error(`duplicate node type ${d.type}`);
    this.nodeTypes.set(d.type, d);
  }
  registerIO(d: IODef) { this.ios.set(d.id, d); }
  registerPanel(d: PanelDef) { this.panels.set(d.id, d); }
  registerFamily(d: FamilyDef) { this.families.set(d.id, d); }
  setTypeRule(rule: (from: string, to: string) => boolean) { this.typeRule = rule; }
  /** Everything registered, by plugin (for Preferences → Plugins). */
  plugins = new Map<string, PluginInfo>();
  use(p: Plugin) {
    const before = { n: new Set(this.nodeTypes.keys()), p: new Set(this.panels.keys()), t: new Set(this.portTypes.keys()), i: new Set(this.ios.keys()) };
    p.register(this);
    const added = <T>(now: Iterable<T>, was: Set<T>) => [...now].filter((x) => !was.has(x));
    this.plugins.set(p.id, { id: p.id, version: p.version, name: p.name ?? p.id, description: p.description ?? "", requires: p.requires ?? [], required: !!p.required, enabled: true, nodes: added(this.nodeTypes.keys(), before.n), panels: added(this.panels.keys(), before.p), portTypes: added(this.portTypes.keys(), before.t), ios: added(this.ios.keys(), before.i) });
  }
  /** Load the plugins that are not switched off (see `resolvePlugins`) and remember the others so Preferences can list them. */
  useAll(all: readonly Plugin[], off: readonly string[] = []) {
    const { load, skipped } = resolvePlugins(all, off);
    for (const p of load) this.use(p);
    for (const { plugin: p, reason, missing } of skipped) this.plugins.set(p.id, { id: p.id, version: p.version, name: p.name ?? p.id, description: p.description ?? "", requires: p.requires ?? [], required: !!p.required, enabled: false, reason, missing, nodes: [], panels: [], portTypes: [], ios: [] });
    this.pluginOrder = all.map((p) => p.id);
  }
  pluginOrder: string[] = [];
}
