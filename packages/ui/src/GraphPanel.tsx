// The graph editor as its own panel (next to the Timeline instead of a strip under it). It edits the same Player as the Timeline panel, and the selected track / key is shared with it.
// グラフエディターを別パネルにしたもの。Timeline と同じ Player を編集し、選んだトラック・キーは Timeline と共有する。
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import type { Player, TimelineEdit, ValueTrack } from "../../timeline-core/src";
import { reactPanel } from "./reactPanel";
import { GraphEditor } from "./GraphEditor";
import { ChoiceButton } from "./Controls";
import { tr } from "./i18n";

/** The selected track and key of a Player, shared by the Timeline panel and the Graph panel (one entry per Player). */
interface Sel { track: string; key: number; subs: Set<() => void>; snap: { track: string; key: number } }
const sels = new WeakMap<Player, Sel>();
const selOf = (p: Player): Sel => { let s = sels.get(p); if (!s) { s = { track: "", key: 0, subs: new Set(), snap: { track: "", key: 0 } }; sels.set(p, s); } return s; };
export function useGraphSelection(p: Player): [string, number, (track: string) => void, (key: number) => void] {
  const s = selOf(p); const snap = useSyncExternalStore((f) => { s.subs.add(f); return () => { s.subs.delete(f); }; }, () => s.snap);
  const set = (track: string, key: number) => { if (s.snap.track === track && s.snap.key === key) return; s.snap = { track, key }; s.subs.forEach((f) => f()); };
  return [snap.track, snap.key, (t) => set(t, 0), (k) => set(s.snap.track, k)];
}
/** Select a track and key from outside (e.g. an app's own button). */
export function selectGraphKey(p: Player, track: string, key = 0) { const s = selOf(p); s.snap = { track, key }; s.subs.forEach((f) => f()); }

export interface GraphPanelOptions {
  /** The player whose compositions are edited (the same one the Timeline panel uses). */
  player: Player;
  /** Which composition to show (default: the player's current one). */
  comp?(): string;
  /** Called after an edit (the Player already holds the change), so the app can save. */
  onEdit?(compId: string, e: TimelineEdit): void;
  testId?: string; id?: string; title?: string;
}
/** Register as a panel next to the Timeline: `host.registerPanel(graphPanel({ player }))`. Give the Timeline `graph: false` so the strip under it is not shown twice. */
export function graphPanel(o: GraphPanelOptions) {
  return reactPanel({ id: o.id ?? "graph", title: o.title ?? "Graph", icon: "∿", minSize: { w: 320, h: 200 } }, () => <GraphPanelView o={o} />);
}
function GraphPanelView({ o }: { o: GraphPanelOptions }) {
  const [, bump] = useReducer((x: number) => x + 1, 0); const p = o.player; const t = o.testId ?? "graph-panel";
  useEffect(() => { const i = setInterval(bump, 50); return () => clearInterval(i); }, []);
  const box = useRef<HTMLDivElement>(null); const [h, setH] = useState(240);
  useEffect(() => { const el = box.current; if (!el) return; const f = () => setH(Math.max(120, Math.round(el.clientHeight) - 4)); const ro = new ResizeObserver(f); ro.observe(el); f(); return () => ro.disconnect(); }, []);
  const [selTrack, selKey, setSelTrack, setSelKey] = useGraphSelection(p);
  const id = o.comp?.() ?? p.state.current; const comp = p.comp(id); const st = p.state.comps[id];
  const values = comp.tracks.filter((x): x is ValueTrack => x.kind === "value"); const cur = values.find((x) => x.id === selTrack);
  const doEdit = (e: TimelineEdit) => { p.edit(id, e); o.onEdit?.(id, e); bump(); };
  return <div data-testid={t} style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", padding: "var(--nb-space-2)", boxSizing: "border-box" }}>
    <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
      <span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("トラック", "Track")}</span>
      <ChoiceButton value={cur?.id ?? ""} testId={`${t}-track`} width="12em" disabled={!values.length} options={[{ value: "", label: values.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...values.map((x) => ({ value: x.id, label: x.name }))]} onChange={(v) => setSelTrack(String(v))} />
    </div>
    <div ref={box} style={{ flex: 1, minHeight: 0 }}>
      <GraphEditor testId={`${t}-ge`} tracks={values} duration={comp.duration} time={st?.time ?? 0} selTrack={cur?.id ?? ""} selKey={selKey} onSelect={(tid, i) => { setSelTrack(tid); setSelKey(i); }} onEdit={doEdit} height={Math.max(100, h - 36)} />
    </div>
  </div>;
}
