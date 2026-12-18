import { useEffect, useReducer, useState } from "react";
import { CueListPlayer, cueNumber, cueNumberLabel, nextCueNumber, type CueItem } from "../../timeline-core/src";
import { reactPanel } from "./reactPanel";
import { ActionButton, ChoiceButton, MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";

export interface CueListPanelOptions {
  /** The player that runs the list; its `cues` array is the list shown (edited in place). */
  player: CueListPlayer;
  /** The Looks the app offers (the base does not know what a Look is; it only lists names). */
  looks(): { id: string; name: string }[];
  /** Called after the list was edited (add, remove, a field) so the app can save it. */
  onChange?(cues: CueItem[]): void;
  /** Called after Go / Back / jump, with the index now current. */
  onGo?(index: number): void;
  id?: string; title?: string;
}
const num = (s: string): number | null => { const v = Number(s.trim()); return s.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null; };
const COLS = "1.5em 3.6em minmax(6em,1fr) 9em 4.6em 4.6em 4.6em";

/**
 * Cue list panel (theatre style): one row per cue (name, Look, fade s, delay s, Follow s) and a Go / Back bar. App-neutral: the Looks are the app's.
 * Position rules: the toolbar and every row have a fixed height and column widths; the ▶ mark moves inside its own column; the fade progress is a bar of fixed size.
 * Go also on the space bar when no field is being edited.
 */
export function cueListPanel(o: CueListPanelOptions) {
  return reactPanel({ id: o.id ?? "cuelist", title: o.title ?? "Cue list", icon: "▶", minSize: { w: 480, h: 180 } }, () => <CueListView o={o} />);
}

function CueListView({ o }: { o: CueListPanelOptions }) {
  const p = o.player; const [, bump] = useReducer((x: number) => x + 1, 0); const [sel, setSel] = useState(0); const [badGoto, setBadGoto] = useState(false);
  useEffect(() => { const t = setInterval(bump, 100); return () => clearInterval(t); }, []);
  const edit = (f: () => void) => { f(); o.onChange?.(p.cues); bump(); };
  const go = (f: () => number) => { const i = f(); o.onGo?.(i); bump(); };
  const looks = o.looks(); const st = p.state(); const n = p.cues.length;
  const add = () => edit(() => { const at = Math.min(n, sel + 1); const id = `q${Date.now().toString(36)}${n}`; const q = nextCueNumber(p.cues, at - 1); p.cues.splice(at, 0, { id, name: `Cue ${cueNumberLabel(q)}`, num: q, ref: looks[0]?.id ?? "", fade: 2 }); setSel(at); });
  const remove = () => edit(() => { if (!n) return; p.cues.splice(sel, 1); setSel(Math.max(0, Math.min(sel, p.cues.length - 1))); });
  const hdr: React.CSSProperties = { color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", whiteSpace: "nowrap", overflow: "hidden" };
  return <div data-testid="cuelist" tabIndex={0} onKeyDown={(e) => { if (e.code === "Space" && !(e.target as HTMLElement).closest("input,button")) { e.preventDefault(); go(() => p.go()); } }} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", height: "100%", outline: "none" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", flex: "0 0 auto", minHeight: "var(--nb-ctl-h)" }}>
      <StatusButton variant="toggle" on={false} testId="cue-go" title={tr("次のキューへ（スペースキー）", "Go to the next cue (space bar)")} onClick={() => go(() => p.go())}>Go</StatusButton>
      <ActionButton testId="cue-back" title={tr("前のキューへ", "Back one cue")} onClick={() => go(() => p.back())}>Back</ActionButton>
      <ActionButton testId="cue-add" title={tr("選んだ行の後ろに足す", "Add after the selected row")} onClick={add}>+</ActionButton>
      <ActionButton testId="cue-remove" title={tr("選んだ行を消す", "Remove the selected row")} onClick={remove} disabled={!n}>−</ActionButton>
      <TextField mono value="" placeholder={tr("番号へ", "Go to #")} invalid={badGoto} testId="cue-goto" ariaLabel={tr("キュー番号へ移る（12.5 など）", "Go to cue number (e.g. 12.5)")} width={7}
        onCommit={(v) => { const x = Number(v.trim()); if (v.trim() === "") { setBadGoto(false); return; } const i = Number.isFinite(x) ? p.gotoNumber(x) : -1; if (i < 0) setBadGoto(true); else { setBadGoto(false); setSel(i); o.onGo?.(i); } bump(); }} />
      <span style={{ flex: 1 }} />
      <MonoValue chars={12} testId="cue-pos" align="right">{p.index >= 0 ? `${p.index + 1} / ${n}` : `– / ${n}`}</MonoValue>
    </div>
    <div data-testid="cue-progress" style={{ flex: "0 0 auto", height: "var(--nb-space-1)", background: "var(--nb-line)", borderRadius: "var(--nb-radius)", overflow: "hidden" }}><div style={{ width: `${Math.round(st.progress * 100)}%`, height: "100%", background: "var(--nb-accent)" }} /></div>
    <div style={{ display: "grid", gridTemplateColumns: COLS, gap: "var(--nb-space-1)", flex: "0 0 auto", alignItems: "center" }}>
      <span /><span style={hdr}>#</span><span style={hdr}>{tr("名前", "Name")}</span><span style={hdr}>Look</span><span style={hdr}>{tr("フェード", "Fade")} s</span><span style={hdr}>{tr("遅れ", "Delay")} s</span><span style={hdr}>Follow s</span>
    </div>
    <div style={{ flex: 1, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      {p.cues.map((c, i) => <div key={c.id} data-testid="cue-row" data-current={i === p.index ? "1" : "0"} data-selected={i === sel ? "1" : "0"} onPointerDown={() => setSel(i)}
        style={{ display: "grid", gridTemplateColumns: COLS, gap: "var(--nb-space-1)", alignItems: "center", height: "var(--nb-ctl-h)", overflow: "hidden", flex: "0 0 auto", background: i === sel ? "color-mix(in srgb, var(--nb-accent) 12%, var(--nb-panel))" : "transparent", boxShadow: i === p.index ? "inset 0.1875rem 0 var(--nb-accent)" : "none" }}>
        <span aria-hidden style={{ color: "var(--nb-accent)", textAlign: "center", lineHeight: 1, height: "1em", overflow: "hidden" }}>{i === p.index ? "▶" : ""}</span>
        <TextField mono value={cueNumberLabel(cueNumber(p.cues, i))} testId={`cue-num-${i}`} ariaLabel="number" onCommit={(v) => { const x = Number(v.trim()); if (v.trim() !== "" && Number.isFinite(x) && x > 0 && !p.cues.some((q, j) => j !== i && Math.abs(cueNumber(p.cues, j) - x) < 1e-9)) edit(() => { c.num = x; }); }} />
        <TextField value={c.name} onCommit={(v) => edit(() => { c.name = v; })} testId={`cue-name-${i}`} ariaLabel="name" />
        <div style={{ minWidth: 0, overflow: "hidden" }}><ChoiceButton value={c.ref} options={looks.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => edit(() => { c.ref = v; })} testId={`cue-look-${i}`} /></div>
        <TextField mono value={String(c.fade)} invalid={false} onCommit={(v) => { const x = num(v); if (x !== null) edit(() => { c.fade = x; }); }} testId={`cue-fade-${i}`} ariaLabel="fade" />
        <TextField mono value={String(c.delay ?? 0)} onCommit={(v) => { const x = num(v); if (x !== null) edit(() => { c.delay = x; }); }} testId={`cue-delay-${i}`} ariaLabel="delay" />
        <TextField mono value={c.follow == null ? "" : String(c.follow)} placeholder="Go" onCommit={(v) => { if (v.trim() === "") edit(() => { c.follow = null; }); else { const x = num(v); if (x !== null) edit(() => { c.follow = x; }); } }} testId={`cue-follow-${i}`} ariaLabel="follow" />
      </div>)}
    </div>
  </div>;
}
