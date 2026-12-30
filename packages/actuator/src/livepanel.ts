import type { PanelDef } from "../../core/src";
import { domWidgets } from "./widgets";
import { actuatorFrames, requestZeroFrames, sessionArm, sessionGo, LIMITS } from "./dmx";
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
    let estop = ((api.getGraph().nodes.find((n) => n.id === LIVE_DMX_NODE)?.params as Record<string, number> | undefined)?.estop ?? 0) >= 0.5, rig: VirtualRig | null = null, last = 0, pending = false;
    const node = () => api.getGraph().nodes.find((n) => n.id === LIVE_DMX_NODE);
    // The base's toggle button (same look and fixed size as every other toggle); ON = pressed.
    const btn = domWidgets().domToggleButton({ label: "E-STOP", on: estop, title: "全ユニットを 0 に / zero every unit", testId: "estop", onToggle: () => { estop = !estop; if (estop) requestZeroFrames(); api.send({ type: "setParam", node: LIVE_DMX_NODE, key: "estop", value: estop ? 1 : 0 }); show(); refresh(); } });
    host.appendChild(btn.el as El);
    // ARM: session-only (not saved). Off at every start; pressing it also sets the node's armed param so the graph re-evaluates. Sending still needs a main-process output (not connected yet).
    const arm = domWidgets().domToggleButton({ label: "ARM", on: sessionArm.on, title: "出力を有効にする（保存されない）/ enable output (not saved)", testId: "arm", onToggle: () => { sessionArm.on = !sessionArm.on; arm.update({ on: sessionArm.on }); api.send({ type: "setParam", node: LIVE_DMX_NODE, key: "armed", value: sessionArm.on ? 1 : 0 }); refresh(); } });
    host.appendChild(arm.el as El);
    // Go: starts the show from its head (the app's show clock). ARM alone sends nothing: output needs ARM and Go. Session-only; leaving Live switches both off.
    const go = domWidgets().domToggleButton({ label: "Go", on: sessionGo.on, title: "ショーを頭から始める。出力には ARM と Go の両方が要る（保存されない）/ start the show from its head; output needs ARM and Go (not saved)", testId: "go", onToggle: () => { sessionGo.on = !sessionGo.on; go.update({ on: sessionGo.on }); sessionGo.onGo?.(sessionGo.on); api.send({ type: "setParam", node: LIVE_DMX_NODE, key: "armed", value: sessionArm.on ? 1 : 0 }); refresh(); } });
    host.appendChild(go.el as El);
    // 実機の指令: the swarm shows the bend the real device would make (one wire at a time, duty capped at LIMITS.mainMax) instead of the ideal drive. It sets show.real's `real` param, which feeds the swarm and the output node. Sends nothing.
    // Real command: the swarm shows the bend the real device would make (one wire at a time, capped duty) instead of the ideal drive. Sends nothing.
    const REAL_NODE = "show.real";
    const realOn = () => ((api.getGraph().nodes.find((x) => x.id === REAL_NODE)?.params as Record<string, number> | undefined)?.real ?? 0) >= 0.5;
    const real = domWidgets().domToggleButton({ label: "実機の指令 / Real command", on: realOn(), title: "ON: 群を実機の指令（1 本ずつ・上限 20%）での曲がりで見せる。OFF: 理想の動き / ON: show the swarm as the real device would move (one wire at a time, duty cap 20 %). OFF: the ideal motion", testId: "real-command", onToggle: () => { api.send({ type: "setParam", node: REAL_NODE, key: "real", value: realOn() ? 0 : 1 }); real.update({ on: !realOn() }); refresh(); } });
    host.appendChild(real.el as El);
    const show = () => btn.update({ on: estop });
        const lines = [mk("nb-row"), mk("nb-row"), mk("nb-row"), mk("nb-row"), mk("nb-row")]; lines.forEach((l) => { l.style.fontFamily = "monospace"; l.style.height = "18px"; l.style.whiteSpace = "nowrap"; l.style.overflow = "hidden"; });
    function refresh() {
      const n = node();
      if (!n) { lines[0].textContent = `— ${LIVE_DMX_NODE} なし / missing`; return; }
      const armed = ((n.params as Record<string, number>).armed ?? 0) >= 0.5 && sessionArm.on && sessionGo.on;
      const units = (api.getOutput(LIVE_DMX_NODE, "units") as Float32Array | undefined)?.[0] ?? 0;
      if (!rig || rig.units.length !== units) rig = new VirtualRig(units);
      const now = Date.now(), dt = last ? Math.min(0.2, (now - last) / 1000) : 1 / 44; last = now;
      rig.step(dt, actuatorFrames.size ? new Map(actuatorFrames) : null);
      const v = rig.violations.length;
      lines[0].textContent = `実機へ送信: なし（ドライラン）/ real output: none (dry run)`;
      lines[1].textContent = `armed ${armed ? "1" : "0"}  ·  units ${units}  ·  通電 energised ${rig.energised}`;
      lines[2].textContent = `偽の実機 virtual rig: 通電${rig.energised}  違反 violations ${v}`;
      real.update({ on: realOn() });
      lines[4].textContent = realOn() ? `曲がり量は仮: ${LIMITS.mainMax * 100}% でどれだけ曲がるかは出典なし / bend at ${LIMITS.mainMax * 100}% is provisional (no source)` : "";
      lines[4].style.color = "#c26a00";
      lines[3].textContent = estop ? "E-STOP 中 / E-STOP is ON" : v ? `${rig.violations[v - 1].kind} (unit ${rig.violations[v - 1].unit})` : "OK";
    }
    refresh();
    const off = api.on((e) => { if (e.type === "tick") { refresh(); return; } if (e.type === "graphChanged" && !pending) { pending = true; (globalThis as unknown as { requestAnimationFrame(f: () => void): void }).requestAnimationFrame(() => { pending = false; refresh(); }); } }, { tick: true });
    return () => { off(); btn.dispose(); arm.dispose(); go.dispose(); real.dispose(); };
  },
};
