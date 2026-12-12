import type { createHost } from "../../core/src";
type Host = ReturnType<typeof createHost>;
const modes: { id: "sim" | "device" | "both"; label: string }[] = [{ id: "sim", label: "シミュレーション" }, { id: "device", label: "実機" }, { id: "both", label: "両方" }];

/** Top bar: simulation/device/both switch and an always-visible Stop All. */
export function TopBar({ onUndo, onRedo, extra, host, mode, onSave, onOpen, running, onToggle, onStep, theme, onTheme, onGroup, canGroup, onStopAll }: { onUndo?(): void; onRedo?(): void; extra?: React.ReactNode; onStopAll?(): void; onGroup?(): void; canGroup?: boolean; theme?: string; onTheme?(): void; host: Host; mode: "sim" | "device" | "both"; onSave?(): void; onOpen?(): void; running?: boolean; onToggle?(): void; onStep?(): void }) {
  const btn = { padding: "6px 12px", color: "var(--nb-fg)", background: "transparent", border: "1px solid var(--nb-line)", borderRadius: 6, cursor: "pointer" } as const;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", padding: 8, background: "var(--nb-panel)", borderBottom: "1px solid var(--nb-line)" }}>
      {modes.map((m) => <button key={m.id} aria-pressed={mode === m.id} onClick={() => host.send({ type: "setMode", mode: m.id })}
        style={{ padding: "6px 12px", color: mode === m.id ? "var(--nb-on-accent)" : "var(--nb-fg)", background: mode === m.id ? "var(--nb-accent)" : "transparent", border: "1px solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>{m.label}</button>)}
      {onUndo && <button aria-label="元に戻す / Undo" title="元に戻す / Undo (Ctrl+Z)" onClick={onUndo} style={btn}>↶</button>}
      {onRedo && <button aria-label="やり直す / Redo" title="やり直す / Redo (Ctrl+Shift+Z)" onClick={onRedo} style={btn}>↷</button>}
      {onToggle && <button style={btn} onClick={onToggle}>{running ? "⏸ 一時停止 / Pause" : "▶ 実行 / Run"}</button>}
      {onStep && <button style={btn} onClick={onStep}>⏭ 1 ステップ / Step</button>}
      <div style={{ flex: 1 }} />
      {extra}
      {onTheme && <button style={btn} onClick={onTheme} title="ライト／ダーク / Light-Dark">{theme === "dark" ? "☀ ライト" : "☾ ダーク"}</button>}
      {onOpen && <button style={btn} onClick={onOpen}>開く / Open</button>}
      {onSave && <button style={btn} onClick={onSave}>保存 / Save</button>}
      <button title="選択をグループにまとめる / Group selection (Ctrl+G)" disabled={!canGroup} onClick={onGroup} style={{ ...btn, cursor: canGroup ? "pointer" : "default", opacity: canGroup ? 1 : 0.4 }}>⧉ グループ / Group</button>
      <button onClick={() => { host.send({ type: "stopAll" }); onStopAll?.(); }} style={{ padding: "6px 16px", fontWeight: 700, color: "var(--nb-on-warn)", background: "var(--nb-warn)", border: "none", borderRadius: 6, cursor: "pointer" }}>■ 全停止 / Stop all</button>
    </div>
  );
}
