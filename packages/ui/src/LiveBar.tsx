import { ActionButton, StatusButton, ToggleButton } from "./Controls";
import { SliderNumber } from "./SliderNumber";
import { tr } from "./i18n";
import { runStopHooks } from "./stopHooks";

/** Output state shown by the LiveBar: LIVE (sending to real equipment), DRY-RUN (computed, nothing sent), OFF. */
export type LiveState = "live" | "dry-run" | "off";
export interface LiveBarProps {
  /** Output state lamp (read only: an app decides when it is live). */
  state: LiveState;
  /** Stop all: also runs the registered stop hooks. The app's own `onStop` runs first (e.g. to blackout). Omit to hide. */
  onStop?(): void;
  /** Master 0..1. Omit to hide. */
  master?: { value: number; onChange(v: number): void };
  /** Blackout toggle. Omit to hide. */
  blackout?: { on: boolean; onToggle(): void };
  /** Cue transport. Omit either to hide. `next` is shown on the Go button when given. */
  go?: { onGo(): void; next?: string; disabled?: boolean };
  back?: { onBack(): void; disabled?: boolean };
  /** Narrow panels: let the parts wrap onto 2–3 rows instead of running out of the panel. Where a part lands depends only on the width, never on an operation. Default false (one row). */
  wrap?: boolean;
  testId?: string;
}
const LABELS: Record<LiveState, [string, string]> = { live: ["出力中", "LIVE"], "dry-run": ["試走", "DRY-RUN"], off: ["停止", "OFF"] };
/**
 * The show-time control strip: output lamp, Stop all, Master, Blackout, Back / Go. The app passes values and callbacks only.
 * Every part has a fixed size (the lamp reserves the widest label), so nothing moves when a state changes.
 */
export function LiveBar({ state, onStop, master, blackout, go, back, wrap = false, testId = "live-bar" }: LiveBarProps) {
  const all = [LABELS.live, LABELS["dry-run"], LABELS.off].map(([ja, en]) => tr(ja, en));
  const [ja, en] = LABELS[state];
  return <div data-testid={testId} data-state={state} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", flexWrap: wrap ? "wrap" : "nowrap", minWidth: 0 }}>
    <StatusButton variant="status" on={state === "live"} labels={all} testId={`${testId}-state`} title={tr("出力の状態", "Output state")}>{tr(ja, en)}</StatusButton>
    {onStop && <StatusButton variant="danger" testId={`${testId}-stop`} title={tr("すべて止める", "Stop all")} onClick={() => { onStop(); runStopHooks(); }}>{tr("停止", "Stop")}</StatusButton>}
    {master && <div style={{ width: "14rem", flex: "none" }}><SliderNumber value={master.value} onCommit={master.onChange} min={0} max={1} step={0.01} defaultValue={1} name="Master" testId={`${testId}-master`} boxWidth={4.5} /></div>}
    {blackout && <ToggleButton on={blackout.on} onToggle={blackout.onToggle} testId={`${testId}-blackout`} title={tr("暗転（B）", "Blackout (B)")}>{tr("暗転", "Blackout")}</ToggleButton>}
    {(back || go) && <span style={{ flex: 1 }} />}
    {back && <ActionButton onClick={back.onBack} disabled={back.disabled} testId={`${testId}-back`} title={tr("戻る（Backspace）", "Back (Backspace)")}>{tr("戻る", "Back")}</ActionButton>}
    {go && <ActionButton onClick={go.onGo} disabled={go.disabled} testId={`${testId}-go`} title={tr("進む（Space）", "Go (Space)")}>{go.next ? `${tr("進む", "Go")} ${go.next}` : tr("進む", "Go")}</ActionButton>}
  </div>;
}
