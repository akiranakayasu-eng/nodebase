// 出力パネル（@nodebase/ui の Output）に出す、ENTTEC と sACN の接続先。設定・状態はここ、送る中身（フレーム）はアプリが渡す。
// Output-panel targets for ENTTEC and sACN: settings and status live here, the frames come from the app. Nothing is sent while dry-run is on (the default).
import { createOutputController, type OutputController } from "../../ui/src/outputModel";
import { createEnttecSender, listEnttecPorts, type EnttecSender, type EnttecOptions, type SerialPortInfo } from "./enttec";
import { createSender, createFrameLimiter, type Sender, type UdpSocketLike } from "./sender";

export interface EnttecTarget { controller: OutputController; /** the app calls this with each frame (1..512 slots) */ push(slots: ArrayLike<number>, nowMs?: number): void; dispose(): Promise<void> }
export function createEnttecTarget(o: { list?: () => Promise<SerialPortInfo[]>; sender?: (opts: EnttecOptions) => EnttecSender; maxFps?: number } = {}): EnttecTarget {
  const make = o.sender ?? createEnttecSender;
  let sender: EnttecSender | undefined; let lim = createFrameLimiter(o.maxFps ?? 44);
  const c: OutputController = createOutputController({
    id: "enttec", ja: "DMX USB Pro", en: "DMX USB Pro", defaults: { port: "", fps: o.maxFps ?? 44 },
    fields: [
      { id: "port", ja: "シリアルポート", en: "Serial port", kind: "choice", options: async () => (await listEnttecPorts({ list: o.list, all: true })).map((p) => ({ value: p.path, label: `${p.path}${p.manufacturer ? ` (${p.manufacturer})` : ""}` })) },
      { id: "fps", ja: "上限 fps", en: "Max fps", kind: "number", min: 1, max: 44 },
    ],
    onChange(id, v) { if (id === "fps") lim = createFrameLimiter(Math.min(44, Math.max(1, Number(v) || 44))); if (id === "port") void close(); },
    onEnabled(v) { if (!v) void close(); },
    zero() { sender?.blackout(); },
  });
  const close = async () => { const s = sender; sender = undefined; if (s) { try { s.blackout(); } catch { /* ignore */ } await s.close(); } c.setState("disconnected"); };
  const ensure = () => {
    if (sender || !c.target.values.port) return;
    c.setState("connecting");
    sender = make({ path: String(c.target.values.port), onError: (e) => c.setState("error", String((e as Error)?.message ?? e)), onState: (s) => { if (s === "open") c.setState("disconnected"); } });
    void sender.open().catch((e) => c.setState("error", String((e as Error)?.message ?? e)));
  };
  return {
    controller: c,
    push(slots, nowMs = Date.now()) {
      if (!c.target.enabled || !lim.allow(nowMs)) return;
      if (!c.target.dryRun) ensure();
      c.frame(() => (sender ? sender.sendFrame(slots) : false), nowMs);
    },
    dispose: close,
  };
}

export interface SacnTarget { controller: OutputController; push(universe: number, slots: ArrayLike<number>, nowMs?: number): void; dispose(): void }
export function createSacnTarget(o: { socket?: UdpSocketLike; sender?: Sender; maxFps?: number } = {}): SacnTarget {
  let sender = o.sender; let lim = createFrameLimiter(o.maxFps ?? 44);
  const get = () => (sender ??= createSender({ socket: o.socket }));
  const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const c: OutputController = createOutputController({
    id: "sacn", ja: "sACN", en: "sACN", defaults: { mode: "multicast", host: "", priority: 100, fps: o.maxFps ?? 44, from: 1, to: 1 },
    fields: [
      { id: "mode", ja: "送り方", en: "Mode", kind: "choice", options: () => [{ value: "multicast", label: "multicast" }, { value: "unicast", label: "unicast" }] },
      { id: "host", ja: "宛先 IP", en: "Destination IP", kind: "text", visibleWhen: (v) => v.mode === "unicast" },
      { id: "from", ja: "ユニバース 最初", en: "Universe from", kind: "number", min: 1, max: 63999 },
      { id: "to", ja: "ユニバース 最後", en: "Universe to", kind: "number", min: 1, max: 63999 },
      { id: "priority", ja: "優先度", en: "Priority", kind: "number", min: 0, max: 200 },
      { id: "fps", ja: "上限 fps", en: "Max fps", kind: "number", min: 1, max: 60 },
    ],
    onChange(id, v) { if (id === "fps") lim = createFrameLimiter(Math.min(60, Math.max(1, Number(v) || 44))); },
    zero() { const v = c.target.values; if (c.target.dryRun) return; for (let u = num(v.from, 1); u <= num(v.to, 1); u++) get().sendSacn(u, new Uint8Array(512), { unicast: v.mode === "unicast" && v.host ? String(v.host) : undefined, priority: num(v.priority, 100) }); /* all-zero DATA only: it is held and sent every frame, so a stream-terminated flag every frame would make receivers drop this source and switch to another sender (a desk, a box) in between */ },
  });
  return {
    controller: c,
    push(universe, slots, nowMs = Date.now()) {
      const v = c.target.values;
      if (!c.target.enabled || universe < num(v.from, 1) || universe > num(v.to, 1) || !lim.allow(nowMs)) return;
      c.frame(() => { get().sendSacn(universe, slots, { unicast: v.mode === "unicast" && v.host ? String(v.host) : undefined, priority: num(v.priority, 100) }); }, nowMs);
    },
    dispose() { if (sender) { const v = c.target.values; if (c.target.enabled && !c.target.dryRun) for (let u = num(v.from, 1); u <= num(v.to, 1); u++) { try { sender.terminateSacn(u, { unicast: v.mode === "unicast" && v.host ? String(v.host) : undefined }); } catch { /* socket already gone */ } } } sender?.close(); },
  };
}
