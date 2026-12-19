import type { PanelDef } from "../../core/src";
import { everyFrame } from "./frameloop";
import { actuatorFrames, requestZeroFrames } from "./dmx";
import { VirtualRig } from "./virtualrig";
// Live: 実機なしで見られる「出力の状態」と E-STOP。出力は actuator.dmx の frames を偽の実機（VirtualRig）に通す。実機には何も送らない。
// Live: output state and E-STOP you can watch without hardware. The frames of actuator.dmx run through a fake device (VirtualRig); nothing is sent to hardware.
export const LIVE_DMX_NODE = "show.dmx";
interface El { className?: string; textContent: string | null; style: Record<string, string>; appendChild(c: El): unknown; addEventListener(t: string, f: () => void): void }
interface Host extends El { ownerDocument: { createElement(tag: string): El } }
export const liveOutputPanel: PanelDef = {
  id: "actuator.live",
  title: "Output",
  icon: "◉",
  slot: "own",
  minSize: { w: 240, h: 120 },
  maxInstances: 1,
  mount(container, api) {
    const host = container as unknown as Host, doc = host.ownerDocument;
    const mk = (cls: string) => { const e = doc.createElement("div"); e.className = cls; host.appendChild(e); return e; };
    const btn = doc.createElement("button"); btn.style.width = "200px"; btn.style.height = "32px"; btn.style.whiteSpace = "nowrap"; btn.style.color = "#fff"; host.appendChild(btn);
    const lines = [mk("nb-row"), mk("nb-row"), mk("nb-row"), mk("nb-row")]; lines.forEach((l) => { l.style.fontFamily = "monospace"; l.style.height = "18px"; l.style.whiteSpace = "nowrap"; l.style.overflow = "hidden"; });
    let estop = ((api.getGraph().nodes.find((n) => n.id === LIVE_DMX_NODE)?.params as Record<string, number> | undefined)?.estop ?? 0) >= 0.5, rig: VirtualRig | null = null, last = 0, pending = false;
    const node = () => api.getGraph().nodes.find((n) => n.id === LIVE_DMX_NODE);
    const show = () => { btn.textContent = estop ? "■ E-STOP ON（押すと解除）" : "E-STOP"; btn.style.background = estop ? "#c0392b" : "#555"; };
    btn.addEventListener("click", () => { estop = !estop; if (estop) requestZeroFrames(); api.send({ type: "setParam", node: LIVE_DMX_NODE, key: "estop", value: estop ? 1 : 0 }); show(); refresh(); });
    function refresh() {
      const n = node();
      if (!n) { lines[0].textContent = `— ${LIVE_DMX_NODE} なし / missing`; return; }
      const armed = ((n.params as Record<string, number>).armed ?? 0) >= 0.5;
      const units = (api.getOutput(LIVE_DMX_NODE, "units") as Float32Array | undefined)?.[0] ?? 0;
      if (!rig || rig.units.length !== units) rig = new VirtualRig(units);
      const now = Date.now(), dt = last ? Math.min(0.2, (now - last) / 1000) : 1 / 44; last = now;
      rig.step(dt, actuatorFrames.size ? new Map(actuatorFrames) : null);
      const v = rig.violations.length;
      lines[0].textContent = `実機へ送信: なし（ドライラン）/ real output: none (dry run)`;
      lines[1].textContent = `armed ${armed ? "1" : "0"}  ·  units ${units}  ·  通電 energised ${rig.energised}`;
      lines[2].textContent = `偽の実機 virtual rig: 通電${rig.energised}  違反 violations ${v}`;
      lines[3].textContent = estop ? "E-STOP 中 / E-STOP is ON" : v ? `${rig.violations[v - 1].kind} (unit ${rig.violations[v - 1].unit})` : "OK";
    }
    show(); refresh();
    const off = api.on((e) => { if (e.type === "graphChanged" && !pending) { pending = true; (globalThis as unknown as { requestAnimationFrame(f: () => void): void }).requestAnimationFrame(() => { pending = false; refresh(); }); } });
    const stopLoop = everyFrame(refresh);
    return () => { stopLoop(); off(); };
  },
};
