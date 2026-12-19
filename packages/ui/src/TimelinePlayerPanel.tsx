import { useEffect, useReducer, useState } from "react";
import { reactPanel } from "./reactPanel";
import { TimelinePanel } from "./TimelinePanel";
import { resolve, isSeqCue, type Clip, type Player, type TimelineEdit } from "../../timeline-core/src";
import { ActionButton, ChoiceButton, MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";

export interface TimelinePlayerPanelOptions {
  /** The player that runs the show. Its project holds the compositions (the app saves them, e.g. in `app.<appId>`). Something else advances it (see createPlayerClock). */
  player: Player;
  /** Which composition to show (default: the player's current one). */
  comp?(): string;
  /** Called after the panel moved the playhead, started / paused or jumped to a cue, so the app can send events or save. */
  onTransport?(what: "seek" | "play" | "pause" | "cue", compId: string): void;
  clipText?(c: Clip): string;
  onSelectClip?(clipId: string | null): void;
  /** Show the edit strip (scenes: add / length / Go-wait / name / order / remove; markers: add at the playhead / name / time / stop / remove). Default true; false = view only. */
  edit?: boolean;
  /** The scenes the app can put on the timeline (for "+ Scene"). Without it "+ Scene" is not shown. */
  scenes?(): { id: string; name: string }[];
  /** Called after the panel edited the composition (the Player already holds the change), so the app can save. */
  onEdit?(compId: string, e: TimelineEdit): void;
  /** data-testid of the panel's root box (for an app's demo scenario to point at). Default "timeline-player". */
  testId?: string;
  id?: string; title?: string;
}
/**
 * Timeline panel for an app: give it a timeline-core Player and register it (`host.registerPanel(timelinePanel({ player }))`, e.g. in the lower area of a mode).
 * It shows the composition, the playhead and the cues, and handles seek (click on the ruler), play / pause and cue jumps itself; the app only keeps the Player and advances it.
 * Driving it from an app clock (transport) is the intended use: call `player.advance(dt)` with the app's dt, and for a jump from outside use `player.goto(t)` / `play()` / `pause()` (the public commands) — do not write `player.state` by hand. `onTransport` tells the app what the panel itself did, so the app can follow.
 * Size: the root box fills its parent (height 100%, position relative); the host only needs to give the panel area a height.
 */
export function timelinePanel(o: TimelinePlayerPanelOptions) {
  return reactPanel({ id: o.id ?? "timeline", title: o.title ?? "Timeline", icon: "⏱", minSize: { w: 360, h: 200 } }, () => <PlayerView o={o} />);
}
const fmt = (v: number) => String(Number(v.toFixed(3)));
function PlayerView({ o }: { o: TimelinePlayerPanelOptions }) {
  const [, bump] = useReducer((x: number) => x + 1, 0); const p = o.player; const [selClip, setSelClip] = useState<string | null>(null); const [selCue, setSelCue] = useState<string>("");
  useEffect(() => { const t = setInterval(bump, 50); return () => clearInterval(t); }, []);
  const id = o.comp?.() ?? p.state.current; const comp = p.comp(id); const st = p.state.comps[id];
  const editable = o.edit !== false; const t = testIdBase(o);
  const doEdit = (e: TimelineEdit) => { p.edit(id, e); o.onEdit?.(id, e); bump(); };
  const r = resolve(p.project.compositions.find((c) => c.id === id)!);
  const clip = r.clips.find((c) => c.id === selClip); const seg = clip && clip.lane === 0 ? p.project.compositions.find((c) => c.id === id)!.sequence?.find((s) => s.id === clip.id) : undefined;
  const segIdx = seg ? (p.project.compositions.find((c) => c.id === id)!.sequence ?? []).findIndex((s) => s.id === seg.id) : -1; const nSeg = p.project.compositions.find((c) => c.id === id)!.sequence?.length ?? 0;
  const own = comp.cues.filter((q) => !isSeqCue(q)); const cue = own.find((q) => q.id === selCue);
  const scenes = o.scenes?.() ?? [];
  return <div data-testid={t} style={{ position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    {editable && <div data-testid={`${t}-edit`} style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
        <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("場面", "Scene")}</span>
        {o.scenes && <ChoiceButton value="" options={[{ value: "", label: "+ " + tr("場面を足す", "Add scene") }, ...scenes.map((s) => ({ value: s.id, label: s.name }))]} onChange={(v) => { if (v) { const n = (p.project.compositions.find((c) => c.id === id)!.sequence ?? []).length; doEdit({ type: "addSegment", ref: v, duration: 5, index: segIdx >= 0 ? segIdx + 1 : n }); } }} testId={`${t}-addscene`} />}
        <TextField key={clip?.id} value={clip?.label ?? (seg ? "" : "")} placeholder={tr("名前", "Name")} width={10} disabled={!clip} testId={`${t}-label`} ariaLabel="scene name" onCommit={(v) => clip && doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, label: v } : { type: "clip", id: clip.id, label: v })} />
        <TextField mono key={`d${clip?.id}${clip?.duration}`} value={clip ? fmt(clip.duration) : ""} placeholder="s" width={6} disabled={!clip} testId={`${t}-duration`} ariaLabel="duration s" title={tr("長さ（秒）", "Length (s)")}
          onCommit={(v) => { const x = Number(v.trim()); if (clip && v.trim() !== "" && Number.isFinite(x) && x > 0) doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, duration: x } : { type: "clip", id: clip.id, duration: x }); }} />
        <StatusButton variant="toggle" on={!!seg?.hold} testId={`${t}-hold`} disabled={!seg} title={tr("Go を待つ（この場面の前で止まる）", "Wait for Go (stops before this scene)")} onClick={() => seg && doEdit({ type: "segment", id: seg.id, hold: !seg.hold })}>Go</StatusButton>
        <ActionButton testId={`${t}-left`} disabled={!seg || segIdx <= 0} title={tr("前へ", "Move earlier")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx - 1 })}>◀</ActionButton>
        <ActionButton testId={`${t}-right`} disabled={!seg || segIdx >= nSeg - 1} title={tr("後ろへ", "Move later")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx + 1 })}>▶</ActionButton>
        <ActionButton testId={`${t}-remove`} disabled={!seg} title={tr("この場面を消す", "Remove this scene")} onClick={() => { if (seg) { doEdit({ type: "removeSegment", id: seg.id }); setSelClip(null); } }}>−</ActionButton>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
        <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("マーカー", "Marker")}</span>
        <ActionButton testId={`${t}-addmarker`} title={tr("いまの位置にマーカーを足す", "Add a marker at the playhead")} onClick={() => { const n = own.length + 1; const nid = `m${Date.now().toString(36)}${n}`; doEdit({ type: "addCue", id: nid, t: st?.time ?? 0 }); setSelCue(nid); }}>+</ActionButton>
        <ChoiceButton value={cue?.id ?? ""} options={[{ value: "", label: own.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...own.map((q) => ({ value: q.id, label: `${fmt(q.t)} s  ${q.name}` }))]} onChange={(v) => setSelCue(v)} testId={`${t}-cuepick`} />
        <TextField key={`n${cue?.id}${cue?.name}`} value={cue?.name ?? ""} placeholder={tr("名前", "Name")} width={10} disabled={!cue} testId={`${t}-cuename`} ariaLabel="marker name" onCommit={(v) => cue && v.trim() !== "" && doEdit({ type: "cue", id: cue.id, name: v.trim() })} />
        <TextField mono key={`t${cue?.id}${cue?.t}`} value={cue ? fmt(cue.t) : ""} placeholder="s" width={6} disabled={!cue} testId={`${t}-cuetime`} ariaLabel="marker time s" title={tr("時刻（秒）", "Time (s)")}
          onCommit={(v) => { const x = Number(v.trim()); if (cue && v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "cue", id: cue.id, t: x }); }} />
        <StatusButton variant="toggle" on={cue?.type === "stop"} testId={`${t}-cuestop`} disabled={!cue} title={tr("停止キュー（着いたら止まる）", "Stop cue (pause on arrival)")} onClick={() => cue && doEdit({ type: "cue", id: cue.id, kind: cue.type === "stop" ? "marker" : "stop" })}>Stop</StatusButton>
        <ActionButton testId={`${t}-cueremove`} disabled={!cue} title={tr("このマーカーを消す", "Remove this marker")} onClick={() => { if (cue) { doEdit({ type: "removeCue", id: cue.id }); setSelCue(""); } }}>−</ActionButton>
        <MonoValue chars={9} testId={`${t}-time`} align="right">{fmt(st?.time ?? 0)} s</MonoValue>
      </div>
    </div>}
    <div style={{ flex: 1, minHeight: 0 }}><TimelinePanel composition={comp} time={st?.time ?? 0} playing={!!st?.playing} selectedClip={selClip} clipText={o.clipText} onSelectClip={(c) => { setSelClip(c); o.onSelectClip?.(c); }}
      onSeek={(tt) => { p.goto(tt, id); o.onTransport?.("seek", id); bump(); }}
      onTogglePlay={() => { if (st?.playing) { p.pause(id); o.onTransport?.("pause", id); } else { p.play(id); o.onTransport?.("play", id); } bump(); }}
      onJumpToCue={(cueId) => { const cues = [...comp.cues].sort((a, b) => a.t - b.t); const i = cues.findIndex((c) => c.id === cueId); if (i >= 0) { p.jumpToCue({ index: i + 1 }, id); o.onTransport?.("cue", id); } if (!isSeqCue({ id: cueId } as never)) setSelCue(cueId); bump(); }} /></div>
  </div>;
}
const testIdBase = (o: TimelinePlayerPanelOptions) => o.testId ?? "timeline-player";
