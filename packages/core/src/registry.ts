import type { PortType } from "./types";
export interface PortDef { name: string; type: PortType; default?: unknown }
export interface ParamDef { name: string; default: unknown; min?: number; max?: number; unit?: string }
export interface EvalCtx {
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  state: Record<string, unknown>;
  params: Record<string, unknown>;
  time: number;
  dt: number;
  rng: () => number;
}
export interface NodeTypeDef {
  type: string;
  inputs(params: Record<string, unknown>): PortDef[];
  outputs(params: Record<string, unknown>): PortDef[];
  params: ParamDef[];
  /** true if the output depends on time (re-evaluated every tick) */
  timeDependent?: boolean;
  evaluate(ctx: EvalCtx): void;
}
export interface PortTypeDef { name: string }
export interface IODef { id: string }
/** Messages a panel may send to the engine host. */
export type EngineMessage =
  | { type: "setParam"; node: string; key: string; value: unknown }
  | { type: "setMode"; mode: "sim" | "device" | "both" }
  | { type: "stopAll" }
  | { type: "runJob"; job: string; args?: unknown }
  | { type: "cancelJob"; job: string };
/** Events the host pushes to panels. */
export type HostEvent =
  | { type: "stopped" }
  | { type: "graphChanged" }
  | { type: "mode"; mode: "sim" | "device" | "both" }
  | { type: "jobProgress"; job: string; progress: number; metrics?: Record<string, number> }
  | { type: "jobDone"; job: string; ok: boolean; result?: unknown };
/** What the host gives a panel. The panel never touches the engine directly. */
export interface PanelApi {
  getGraph(): import("./graph").Graph;
  getOutput(node: string, port: string): unknown;
  send(msg: EngineMessage): void;
  on(listener: (e: HostEvent) => void): () => void;
}
/** A panel is mounted into a host-provided element and returns a dispose function. DOM-free types: `container` is unknown here; ui casts it to HTMLElement. */
export interface PanelDef {
  id: string;
  title: string;
  slot: "side" | "bottom" | "top";
  mount(container: unknown, api: PanelApi): () => void;
}
export interface PluginHost {
  registerPortType(def: PortTypeDef): void;
  registerNodeType(def: NodeTypeDef): void;
  registerIO(def: IODef): void;
  registerPanel(def: PanelDef): void;
}
export interface Plugin { id: string; version: string; register(host: PluginHost): void }

export class Registry implements PluginHost {
  nodeTypes = new Map<string, NodeTypeDef>();
  portTypes = new Map<string, PortTypeDef>();
  ios = new Map<string, IODef>();
  panels = new Map<string, PanelDef>();
  registerPortType(d: PortTypeDef) { this.portTypes.set(d.name, d); }
  registerNodeType(d: NodeTypeDef) {
    if (this.nodeTypes.has(d.type)) throw new Error(`duplicate node type ${d.type}`);
    this.nodeTypes.set(d.type, d);
  }
  registerIO(d: IODef) { this.ios.set(d.id, d); }
  registerPanel(d: PanelDef) { this.panels.set(d.id, d); }
  use(p: Plugin) { p.register(this); }
}
