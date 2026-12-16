import type { HostEvent, PanelApi, PanelDef } from "../../core/src";
import type { TrainJobResult } from "./jobs";

export interface TrainView {
  setProgress(progress: number, text: string): void;
  setCurve(history: number[]): void;
  setRunning(running: boolean): void;
  onStart(cb: () => void): void;
  onCancel(cb: () => void): void;
  onSave(cb: () => void): void;
}

/** DOM-free logic of the training panel (testable). */
export class TrainPanelController {
  history: number[] = [];
  result: TrainJobResult | null = null;
  running = false;
  private off: () => void;
  constructor(private api: PanelApi, private view: TrainView, private args: unknown = {}) {
    view.onStart(() => this.start());
    view.onCancel(() => this.cancel());
    view.onSave(() => this.save());
    this.off = api.on((e) => this.handle(e));
  }
  start() { this.history = []; this.running = true; this.view.setRunning(true); this.view.setCurve([]); this.api.send({ type: "runJob", job: "actuator.train", args: this.args }); }
  cancel() { this.api.send({ type: "cancelJob", job: "actuator.train" }); }
  save() {
    if (!this.result) return;
    this.api.send({ type: "setParam", node: "policy", key: "weights", value: this.result.weights });
    this.api.send({ type: "setParam", node: "policy", key: "sizes", value: this.result.sizes });
  }
  private handle(e: HostEvent) {
    if (e.type === "jobProgress" && e.job === "actuator.train") {
      if (e.metrics && typeof e.metrics.best === "number") this.history.push(e.metrics.best);
      this.view.setProgress(e.progress, `反復 ${e.metrics?.iteration ?? "?"} / 最良 ${(e.metrics?.best ?? 0).toFixed(2)}`);
      this.view.setCurve(this.history);
    } else if (e.type === "jobDone" && e.job === "actuator.train") {
      this.running = false; this.view.setRunning(false);
      if (e.ok) { this.result = e.result as TrainJobResult; this.view.setCurve(this.result.history); }
    }
  }
  dispose() { this.off(); }
}

/** Minimal structural DOM types (the package compiles without the DOM lib). */
interface DomEl {
  className?: string;
  textContent: string | null; style: Record<string, string>; disabled?: boolean;
  appendChild(c: DomEl): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void;
}
interface DomHost extends DomEl { ownerDocument: { createElement(tag: string): DomEl; createElementNS(ns: string, tag: string): DomEl } }

/** Training panel (slot "side"): start / cancel / save, progress text and a reward curve. */
export const trainPanel: PanelDef = {
  id: "actuator.train",
  title: "学習 / Training",
  slot: "side", maxInstances: 1, minSize: { w: 220, h: 120 },
  mount(container, api) {
    const host = container as DomHost, doc = host.ownerDocument;
    const mk = (tag: string, text?: string) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; host.appendChild(e); return e; };
    const status = mk("div", "未開始 / idle");
    const start = mk("button", "▶ 学習開始 / Start"), cancel = mk("button", "■ 中止 / Cancel"), save = mk("button", "方策を保存 / Save policy");
    start.className = "nb-primary"; start.setAttribute("data-testid", "train-start"); cancel.setAttribute("data-testid", "train-cancel");
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 240 110"); svg.style.width = "100%"; host.appendChild(svg);
    const line = doc.createElementNS("http://www.w3.org/2000/svg", "polyline"); line.setAttribute("fill", "none"); line.setAttribute("stroke", "currentColor"); svg.appendChild(line);
    const view: TrainView = {
      setProgress: (_p, text) => { status.textContent = text; },
      setCurve: (h) => {
        const lo = Math.min(...h, 0), hi = Math.max(...h, -1e-9), span = hi - lo || 1;
        line.setAttribute("points", h.map((v, i) => `${(i / Math.max(h.length - 1, 1)) * 240},${108 - ((v - lo) / span) * 100}`).join(" "));
      },
      setRunning: (r) => { start.disabled = r; cancel.disabled = !r; },
      onStart: (cb) => start.addEventListener("click", cb),
      onCancel: (cb) => cancel.addEventListener("click", cb),
      onSave: (cb) => save.addEventListener("click", cb),
    };
    const ctl = new TrainPanelController(api, view);
    view.setRunning(false);
    return () => ctl.dispose();
  },
};
