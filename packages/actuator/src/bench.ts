import type { PanelApi, PanelDef } from "../../core/src";
import { domWidgets } from "./widgets";

/** Node ids (std.const nodes) that the bench panel drives, and the sma node it reads back. */
export interface BenchIds { a: string; b: string; c: string; d: string; led: string; sma: string }
export const defaultBenchIds: BenchIds = { a: "bench.a", b: "bench.b", c: "bench.c", d: "bench.d", led: "bench.led", sma: "bench.sma" };

export interface BenchView {
  setValue(key: Key, v: number): void;
  setStatus(text: string): void;
  onChange(cb: (key: Key, v: number) => void): void;
  onPulse(cb: () => void): void;
  onStop(cb: () => void): void;
}
/** a..d = the 4 bearings E, N, W, S (one SMA wire each). The firmware drives ONE wire at a time, so the bench does too. */
export type Key = "a" | "b" | "c" | "d" | "led";
export const WIRE_KEYS = ["a", "b", "c", "d"] as const;
export const WIRE_LABEL: Record<Key, string> = { a: "E", b: "N", c: "W", d: "S", led: "LED" };
export type Scheduler = (ms: number, fn: () => void) => unknown;

/** DOM-free logic of the Bench panel: sliders -> setParam on the bench const nodes; "bend and release" pulse. */
export class BenchController {
  constructor(private api: PanelApi, private view: BenchView, private ids: BenchIds = defaultBenchIds, private after: Scheduler = (ms, fn) => (globalThis as unknown as { setTimeout(f: () => void, m: number): unknown }).setTimeout(fn, ms)) {
    view.onChange((k, v) => this.set(k, v));
    view.onPulse(() => this.pulse());
    view.onStop(() => this.stop());
  }
  set(key: Key, v: number) {
    const value = Math.max(0, Math.min(1, v));
    if (key !== "led" && value > 0) WIRE_KEYS.forEach((o) => { if (o !== key) this.set(o, 0); }); // one wire at a time
    this.api.send({ type: "setParam", node: this.ids[key], key: "value", value });
    this.view.setValue(key, value);
  }
  /** Bend wire A fully for 3 s, then release (a convenient pulse; the firmware itself has no protection, the sender's limit is in LIMITS). */
  pulse(bendSeconds = 3) {
    this.set("a", 1);
    this.after(bendSeconds * 1000, () => this.set("a", 0));
  }
  stop() { WIRE_KEYS.forEach((k) => this.set(k, 0)); this.api.send({ type: "stopAll" }); }
  /** Call on each frame/tick: shows displacement, drive and the protection lock of the sma node. */
  refresh() {
    const get = (p: string) => (this.api.getOutput(this.ids.sma, p) as Float32Array | undefined)?.[0];
    const x = get("x"), ue = get("ue"), lk = get("locked");
    if (x === undefined) { this.view.setStatus("—"); return; }
    this.view.setStatus(`x=${x.toFixed(2)} drive=${(ue ?? 0).toFixed(2)}${lk ? " 強制オフ中 / locked" : ""}`);
  }
}

interface DomEl { className?: string; textContent: string | null; value?: string; type?: string; min?: string; max?: string; step?: string; appendChild(c: DomEl): unknown; addEventListener(t: string, f: () => void): void }
interface DomHost extends DomEl { ownerDocument: { createElement(tag: string): DomEl & { value: string } } }

export const benchPanel: PanelDef = {
  id: "actuator.bench",
  title: "Bench",
  slot: "bottom",
  mount(container, api) {
    const host = container as DomHost, doc = host.ownerDocument;
    const add = <T extends DomEl>(e: T, text?: string) => { if (text !== undefined) e.textContent = text; host.appendChild(e); return e; };
    const sliders = {} as Record<Key, DomEl & { value: string }>;
    let changeCb: (k: Key, v: number) => void = () => {};
    ([...WIRE_KEYS, "led"] as const).forEach((k) => {
      // one line: short label on the left, the slider on the right (UI rule: label left, control right, same row)
      const row = add(doc.createElement("div")); row.className = "nb-row";
      const lab = doc.createElement("span"); lab.className = "nb-label"; lab.textContent = WIRE_LABEL[k]; row.appendChild(lab);
      const r = doc.createElement("input"); r.type = "range"; r.min = "0"; r.max = "1"; r.step = "0.01"; r.value = "0";
      r.addEventListener("input", () => changeCb(k, Number(r.value))); sliders[k] = r; row.appendChild(r);
    });
    let pulseCb: () => void = () => {}, stopCb: () => void = () => {};
    const pulse = domWidgets().domActionButton({ label: "曲げて戻す 3s / Bend & release", testId: "bench-pulse", onClick: () => pulseCb() }), stop = domWidgets().domActionButton({ label: "■ 全停止 / Stop", testId: "bench-stop", onClick: () => stopCb() });
    host.appendChild(pulse.el as DomEl); host.appendChild(stop.el as DomEl);
    const srow = add(doc.createElement("div")); srow.className = "nb-row"; const slab = doc.createElement("span"); slab.className = "nb-label"; slab.textContent = "Out"; srow.appendChild(slab);
    const status = doc.createElement("span"); status.textContent = "—"; srow.appendChild(status);
    const view: BenchView = {
      setValue: (k, v) => { sliders[k].value = String(v); },
      setStatus: (t) => { status.textContent = t; },
      onChange: (cb) => { changeCb = cb; },
      onPulse: (cb) => { pulseCb = cb; },
      onStop: (cb) => { stopCb = cb; },
    };
    const ctl = new BenchController(api, view);
    const off = api.on((e) => { if (e.type === "graphChanged" || e.type === "tick") ctl.refresh(); }, { tick: true });
    return () => { off(); pulse.dispose(); stop.dispose(); };
  },
};
