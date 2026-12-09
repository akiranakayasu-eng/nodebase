import type { createHost } from "../../core/src";
type Host = ReturnType<typeof createHost>;
const modes: { id: "sim" | "device" | "both"; label: string }[] = [{ id: "sim", label: "シミュレーション" }, { id: "device", label: "実機" }, { id: "both", label: "両方" }];

/** Top bar: simulation/device/both switch and an always-visible Stop All. */
export function TopBar({ host, mode }: { host: Host; mode: "sim" | "device" | "both" }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", padding: 8, background: "var(--nb-panel)", borderBottom: "1px solid var(--nb-line)" }}>
      {modes.map((m) => <button key={m.id} aria-pressed={mode === m.id} onClick={() => host.send({ type: "setMode", mode: m.id })}
        style={{ padding: "6px 12px", color: "var(--nb-fg)", background: mode === m.id ? "var(--nb-accent)" : "transparent", border: "1px solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>{m.label}</button>)}
      <div style={{ flex: 1 }} />
      <button onClick={() => host.send({ type: "stopAll" })} style={{ padding: "6px 16px", fontWeight: 700, color: "#fff", background: "var(--nb-warn)", border: "none", borderRadius: 6, cursor: "pointer" }}>■ 全停止 / Stop all</button>
    </div>
  );
}
