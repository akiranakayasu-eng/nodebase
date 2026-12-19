import { useEffect, useReducer, useState } from "react";
import { CueListPlayer, freezeCueNumbers, cueNumber, cueNumberLabel, nextCueNumber, type CueItem } from "../../timeline-core/src";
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
  /** "Update": the app overwrites the Look this cue points at with what is on output now. Shown only when given. */
  updateCue?(cue: CueItem, index: number): void;
  /** The timelines a cue can call when its fade starts (id + name). When given, the third toolbar row shows a "Call" choice for the selected cue. */
  calls?(): { id: string; name: string }[];
  /** Rename a Look (id stays). Shown only when given (a name field for the selected cue's Look). Not part of the list's Undo: the Looks are the app's. */
  renameLook?(id: string, name: string): void;
  id?: string; title?: string;
}
const num = (s: string): number | null => { const v = Number(s.trim()); return s.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null; };
/** Undo/Redo of cue-list edits, kept per player (so it survives the panel being re-opened). Snapshots of the cue array. */
const HIST = new WeakMap<CueListPlayer, { undo: string[]; redo: string[] }>();
const hist = (p: CueListPlayer) => { let h = HIST.get(p); if (!h) { h = { undo: [], redo: [] }; HIST.set(p, h); } return h; };
const restore = (p: CueListPlayer, snap: string) => { p.cues.splice(0, p.cues.length, ...(JSON.parse(snap) as CueItem[])); };
const COLS = "1.5em 3.6em minmax(6em,1fr) 9em 4.6em 4.6em 4.6em 4.6em 4.6em";

/**
 * Cue list panel (theatre style): one row per cue (name, Look, fade s, delay s, Follow s) and a Go / Back bar. App-neutral: the Looks are the app's.
 * Position rules: the toolbar and every row have a fixed height and column widths; the ▶ mark moves inside its own column; the fade progress is a bar of fixed size.
 * Go also on the space bar when no field is being edited.
 */
export function cueListPanel(o: CueListPanelOptions) {
  return reactPanel({ id: o.id ?? "cuelist", title: o.title ?? "Cue list", icon: "▶", minSize: { w: 640, h: 200 } }, () => <CueListView o={o} />);
}

/** Run `f`, which changes `player.cues` directly (e.g. an app's "record to cue"), as ONE step of the cue list's Undo. Returns true when something changed. Cue numbers are frozen first, as for the panel's own edits. */
export function recordCueEdit(p: CueListPlayer, f: () => void): boolean {
  freezeCueNumbers(p.cues); const H = hist(p); const before = JSON.stringify(p.cues); f(); const after = JSON.stringify(p.cues);
  if (after === before) return false;
  H.undo.push(before); if (H.undo.length > 200) H.undo.shift(); H.redo.length = 0; return true;
}
function CueListView({ o }: { o: CueListPanelOptions }) {
  const p = o.player; const [, bump] = useReducer((x: number) => x + 1, 0); const [sel, setSel] = useState(0); const [badGoto, setBadGoto] = useState(false);
  useEffect(() => { const t = setInterval(bump, 100); return () => clearInterval(t); }, []);
  const H = hist(p);
  const edit = (f: () => void) => { recordCueEdit(p, f); o.onChange?.(p.cues); bump(); };
  const step = (from: string[], to: string[]) => { const snap = from.pop(); if (snap === undefined) return; to.push(JSON.stringify(p.cues)); restore(p, snap); setSel((x) => Math.max(0, Math.min(x, p.cues.length - 1))); o.onChange?.(p.cues); bump(); };
  const undo = () => step(H.undo, H.redo), redo = () => step(H.redo, H.undo);
  const fresh = (at: number, base?: CueItem) => { const id = `q${Date.now().toString(36)}${p.cues.length}`; const q = nextCueNumber(p.cues, at - 1); return base ? { ...base, id, num: q, name: `${base.name} copy` } : { id, name: `Cue ${cueNumberLabel(q)}`, num: q, ref: looks[0]?.id ?? "", fade: 2 } as CueItem; };
  const insertAt = (at: number, base?: CueItem) => edit(() => { p.cues.splice(at, 0, fresh(at, base)); setSel(at); });
  const move = (d: -1 | 1) => edit(() => { const j = sel + d; if (j < 0 || j >= p.cues.length) return; const a = p.cues[sel], b = p.cues[j]; const na = cueNumber(p.cues, sel), nb = cueNumber(p.cues, j); p.cues[sel] = b; p.cues[j] = a; a.num = nb; b.num = na; setSel(j); });
  const go = (f: () => number) => { const i = f(); o.onGo?.(i); bump(); };
  const looks = o.looks(); const st = p.state(); const n = p.cues.length;
  const add = () => insertAt(Math.min(n, sel + 1));
  const remove = () => edit(() => { if (!n) return; p.cues.splice(sel, 1); setSel(Math.max(0, Math.min(sel, p.cues.length - 1))); });
  const hdr: React.CSSProperties = { color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", whiteSpace: "nowrap", overflow: "hidden" };
  return <div data-testid="cuelist" tabIndex={0} onKeyDown={(e) => { const inField = !!(e.target as HTMLElement).closest("input,button"); if ((e.metaKey || e.ctrlKey) && e.code === "KeyZ" && !inField) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; } if (e.code === "Space" && !(e.target as HTMLElement).closest("input,button")) { e.preventDefault(); go(() => p.go()); } }} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", height: "100%", outline: "none" }}>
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
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", flex: "0 0 auto", minHeight: "var(--nb-ctl-h)" }}>
      <ActionButton testId="cue-insert-current" title={tr("いま出ているキューの後ろに足す（12 と 13 の間は 12.5）", "Insert after the current cue (between 12 and 13 -> 12.5)")} onClick={() => insertAt(p.index >= 0 ? p.index + 1 : Math.min(n, sel + 1))}>+▶</ActionButton>
      <ActionButton testId="cue-dup" title={tr("選んだ行を複製（後ろに入る）", "Duplicate the selected row (goes after it)")} onClick={() => n && insertAt(sel + 1, p.cues[sel])} disabled={!n}>⧉</ActionButton>
      <ActionButton testId="cue-up" title={tr("上へ（番号は入れ替わる）", "Move up (numbers swap)")} onClick={() => move(-1)} disabled={sel <= 0}>↑</ActionButton>
      <ActionButton testId="cue-down" title={tr("下へ（番号は入れ替わる）", "Move down (numbers swap)")} onClick={() => move(1)} disabled={sel >= n - 1}>↓</ActionButton>
      {o.updateCue && <ActionButton testId="cue-update" title={tr("いま出ている明かりを選んだキューに上書き記録", "Record what is on output now into the selected cue")} onClick={() => edit(() => { o.updateCue!(p.cues[sel], sel); })} disabled={!n}>Update</ActionButton>}
      {o.renameLook && <TextField key={p.cues[sel]?.ref} value={looks.find((l) => l.id === p.cues[sel]?.ref)?.name ?? ""} testId="cue-look-name" ariaLabel={tr("選んだキューの Look の名前", "Look name of the selected cue")} width={9} disabled={!n}
        onCommit={(v) => { const c = p.cues[sel]; if (c && v.trim() !== "") { o.renameLook!(c.ref, v.trim()); bump(); } }} />}
      <span style={{ flex: 1 }} />
      <ActionButton testId="cue-undo" title={tr("元に戻す（Ctrl/Cmd+Z）", "Undo (Ctrl/Cmd+Z)")} onClick={undo} disabled={!H.undo.length}>Undo</ActionButton>
      <ActionButton testId="cue-redo" title={tr("やり直す（Shift+Ctrl/Cmd+Z）", "Redo (Shift+Ctrl/Cmd+Z)")} onClick={redo} disabled={!H.redo.length}>Redo</ActionButton>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", flex: "0 0 auto", minHeight: "var(--nb-ctl-h)" }}>
      <ActionButton testId="cue-here" title={tr("選んだ行のキューへ移る（番号を打たずに）", "Go to the selected row's cue (no need to type its number)")} onClick={() => n && go(() => p.goto(sel))} disabled={!n}>Here</ActionButton>
      {o.calls && <div style={{ flex: "0 0 auto", minWidth: 0 }}><ChoiceButton value={p.cues[sel]?.call ?? ""} options={[{ value: "", label: tr("呼ぶ: なし", "Call: none") }, ...o.calls().map((c) => ({ value: c.id, label: `${tr("呼ぶ", "Call")}: ${c.name}` }))]} onChange={(v) => edit(() => { const c = p.cues[sel]; if (c) c.call = v === "" ? undefined : v; })} testId="cue-call" /></div>}
      <div style={{ flex: 1, minWidth: 0 }}><TextField value={p.cues[sel]?.note ?? ""} key={p.cues[sel]?.id} placeholder={tr("リハ用のメモ（選んだキュー）", "Rehearsal note (selected cue)")} testId="cue-note" ariaLabel="note" disabled={!n}
        onCommit={(v) => edit(() => { const c = p.cues[sel]; if (c) c.note = v === "" ? undefined : v; })} /></div>
    </div>
    <div data-testid="cue-progress" style={{ flex: "0 0 auto", height: "var(--nb-space-1)", background: "var(--nb-line)", borderRadius: "var(--nb-radius)", overflow: "hidden" }}><div style={{ width: `${Math.round(st.progress * 100)}%`, height: "100%", background: "var(--nb-accent)" }} /></div>
    <div style={{ display: "grid", gridTemplateColumns: COLS, gap: "var(--nb-space-1)", flex: "0 0 auto", alignItems: "center" }}>
      <span /><span style={hdr}>#</span><span style={hdr}>{tr("名前", "Name")}</span><span style={hdr}>Look</span><span style={hdr} title={tr("上がる値のフェード（秒）", "Fade Up: seconds for values going up")}>Fade↑ s</span><span style={hdr} title={tr("下がる値のフェード（秒）。空 = 上と同じ", "Fade Down: seconds for values going down. Empty = same as Up")}>Fade↓ s</span><span style={hdr} title={tr("上がる値の遅れ（秒）", "Delay Up: seconds before values going up start")}>Delay↑ s</span><span style={hdr} title={tr("下がる値の遅れ（秒）。空 = 上と同じ", "Delay Down: seconds before values going down start. Empty = same as Up")}>Delay↓ s</span><span style={hdr}>Follow s</span>
    </div>
    <div style={{ flex: 1, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      {p.cues.map((c, i) => <div key={c.id} data-testid="cue-row" data-current={i === p.index ? "1" : "0"} data-selected={i === sel ? "1" : "0"} onPointerDown={() => setSel(i)}
        style={{ display: "grid", gridTemplateColumns: COLS, gap: "var(--nb-space-1)", alignItems: "center", height: "var(--nb-ctl-h)", overflow: "hidden", flex: "0 0 auto", background: i === sel ? "color-mix(in srgb, var(--nb-accent) 12%, var(--nb-panel))" : "transparent", boxShadow: i === p.index ? "inset 0.1875rem 0 var(--nb-accent)" : "none" }}>
        <span aria-hidden style={{ color: "var(--nb-accent)", textAlign: "center", lineHeight: 1, height: "1em", overflow: "hidden" }}>{i === p.index ? "▶" : ""}</span>
        <TextField mono value={cueNumberLabel(cueNumber(p.cues, i))} testId={`cue-num-${i}`} ariaLabel="number" onCommit={(v) => { const x = Number(v.trim()); if (v.trim() !== "" && Number.isFinite(x) && x > 0 && !p.cues.some((q, j) => j !== i && Math.abs(cueNumber(p.cues, j) - x) < 1e-9)) edit(() => { c.num = x; }); }} />
        <TextField value={c.name} onCommit={(v) => edit(() => { c.name = v; })} testId={`cue-name-${i}`} ariaLabel="name" />
        <div style={{ minWidth: 0, overflow: "hidden" }}><ChoiceButton value={c.ref} options={looks.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => edit(() => { c.ref = v; })} testId={`cue-look-${i}`} /></div>
        <TextField mono value={String(c.fade)} invalid={false} onCommit={(v) => { const x = num(v); if (x !== null) edit(() => { c.fade = x; }); }} testId={`cue-fade-${i}`} ariaLabel="fade up" />
        <TextField mono value={c.fadeDown == null ? "" : String(c.fadeDown)} placeholder="=" onCommit={(v) => { if (v.trim() === "") edit(() => { c.fadeDown = undefined; }); else { const x = num(v); if (x !== null) edit(() => { c.fadeDown = x; }); } }} testId={`cue-fadedown-${i}`} ariaLabel="fade down" />
        <TextField mono value={String(c.delay ?? 0)} onCommit={(v) => { const x = num(v); if (x !== null) edit(() => { c.delay = x; }); }} testId={`cue-delay-${i}`} ariaLabel="delay up" />
        <TextField mono value={c.delayDown == null ? "" : String(c.delayDown)} placeholder="=" onCommit={(v) => { if (v.trim() === "") edit(() => { c.delayDown = undefined; }); else { const x = num(v); if (x !== null) edit(() => { c.delayDown = x; }); } }} testId={`cue-delaydown-${i}`} ariaLabel="delay down" />
        <TextField mono value={c.follow == null ? "" : String(c.follow)} placeholder="Go" onCommit={(v) => { if (v.trim() === "") edit(() => { c.follow = null; }); else { const x = num(v); if (x !== null) edit(() => { c.follow = x; }); } }} testId={`cue-follow-${i}`} ariaLabel="follow" />
      </div>)}
    </div>
  </div>;
}

/** Now / Next / Fade left readout for the cue list, as a small component (the app puts it in its own control strip) and as a panel. Fixed layout: names are cut, the time is a fixed-width number. */
export function CueStatus({ player, testId = "cue-status" }: { player: CueListPlayer; testId?: string }) {
  const [, bump] = useReducer((x: number) => x + 1, 0); useEffect(() => { const t = setInterval(bump, 100); return () => clearInterval(t); }, []);
  const i = player.index, st = player.state(); const cur = player.cues[i], nxt = player.cues[i >= 0 ? i + 1 : 0];
  const lab = (c: CueItem | undefined, k: number) => (c ? `${cueNumberLabel(cueNumber(player.cues, k))} ${c.name}` : "–");
  const cell: React.CSSProperties = { display: "flex", gap: "var(--nb-space-1)", alignItems: "center", minWidth: 0, overflow: "hidden", whiteSpace: "nowrap" };
  const k: React.CSSProperties = { color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", flex: "0 0 auto" };
  return <div data-testid={testId} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) 9em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}>
    <div style={cell}><span style={k}>Now</span><span data-testid={`${testId}-now`} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{lab(cur, i)}</span></div>
    <div style={cell}><span style={k}>Next</span><span data-testid={`${testId}-next`} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{lab(nxt, i >= 0 ? i + 1 : 0)}</span></div>
    <div style={cell}><span style={k}>{tr("フェード残り", "Fade left")}</span><MonoValue chars={7} testId={`${testId}-left`} align="right">{st.left.toFixed(1)} s</MonoValue></div>
  </div>;
}
export const cueStatusPanel = (player: CueListPlayer, o: { id?: string; title?: string } = {}) => reactPanel({ id: o.id ?? "cuestatus", title: o.title ?? "Cue status", icon: "▶", minSize: { w: 360, h: 40 } }, () => <CueStatus player={player} />);
