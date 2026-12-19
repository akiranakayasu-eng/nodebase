import { useEffect, useReducer, useState } from "react";
import { reactPanel } from "./reactPanel";
import { TimelinePanel } from "./TimelinePanel";
import { resolve, isSeqCue, sampleValue, type Clip, type Player, type TimelineEdit } from "../../timeline-core/src";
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
  /** Show the edit strip (scenes: add / length / Go-wait / name / order / remove; markers: add at the playhead / name / time / stop / remove). Default true; false = view only; `{ tracks: false }` leaves out the track / keyframe / loop rows. */
  edit?: boolean | { scenes?: boolean; markers?: boolean; tracks?: boolean };
  /** The scenes the app can put on the timeline (for "+ Scene"). Without it "+ Scene" is not shown. */
  scenes?(): { id: string; name: string }[];
  /** Called after the panel edited the composition (the Player already holds the change), so the app can save. */
  onEdit?(compId: string, e: TimelineEdit): void;
  /** How times are written: "sec" (0:01.71, default) or "frames" (min:sec:frame). A small toggle in the transport lets the user switch. */
  timeFormat?: "sec" | "frames";
  /** Show Go (next scene / continue after a Go-wait) and Loop (the loop range on / off) in the transport. Default true. */
  transport?: boolean;
  /** Show the small Frames switch (seconds ↔ min:sec:frame) in the transport. Default true; an app that only uses seconds sets false (the switch is hidden, `timeFormat` still applies). */
  timeFormatToggle?: boolean;
  /** Live use: no editing, play / pause / rewind / seeking are locked (dimmed, in place); the playhead, the next scene and the time left are shown, and only Go works. */
  live?: boolean;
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
  const [, bump] = useReducer((x: number) => x + 1, 0); const [tf, setTf] = useState<"sec" | "frames">(o.timeFormat ?? "sec"); const p = o.player; const [selClip, setSelClip] = useState<string | null>(null); const [selCue, setSelCue] = useState<string>(""); const [selTrack, setSelTrack] = useState<string>(""); const [selKey, setSelKey] = useState(0);
  useEffect(() => { const t = setInterval(bump, 50); return () => clearInterval(t); }, []);
  const id = o.comp?.() ?? p.state.current; const comp = p.comp(id); const st = p.state.comps[id];
  const live = !!o.live; const editable = o.edit !== false && !live; const parts = typeof o.edit === "object" ? o.edit : {}; const showScenes = parts.scenes !== false, showMarkers = parts.markers !== false, showTracks = parts.tracks !== false; const t = testIdBase(o);
  const doEdit = (e: TimelineEdit) => { p.edit(id, e); o.onEdit?.(id, e); bump(); };
  const r = resolve(p.project.compositions.find((c) => c.id === id)!);
  const clip = r.clips.find((c) => c.id === selClip); const seg = clip && clip.lane === 0 ? p.project.compositions.find((c) => c.id === id)!.sequence?.find((s) => s.id === clip.id) : undefined;
  const segIdx = seg ? (p.project.compositions.find((c) => c.id === id)!.sequence ?? []).findIndex((s) => s.id === seg.id) : -1; const nSeg = p.project.compositions.find((c) => c.id === id)!.sequence?.length ?? 0;
  const own = comp.cues.filter((q) => !isSeqCue(q)); const cue = own.find((q) => q.id === selCue);
  const scenes = o.scenes?.() ?? [];
  const srcComp = p.project.compositions.find((c) => c.id === id)!; const track = srcComp.tracks.find((x) => x.id === selTrack) ?? undefined; const keys = track?.kind === "value" ? [...track.keys].sort((a, b) => a.t - b.t) : []; const key = keys[Math.min(selKey, keys.length - 1)]; const ki = key ? keys.indexOf(key) : -1; const lr = srcComp.loopRange;
  return <div data-testid={t} style={{ position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    {editable && <div data-testid={`${t}-edit`} style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      {showScenes && <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
        <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("場面", "Scene")}</span>
        {o.scenes && <ChoiceButton value="" options={[{ value: "", label: "+ " + tr("場面を足す", "Add scene") }, ...scenes.map((s) => ({ value: s.id, label: s.name }))]} onChange={(v) => { if (v) { const n = (p.project.compositions.find((c) => c.id === id)!.sequence ?? []).length; doEdit({ type: "addSegment", ref: v, duration: 5, index: segIdx >= 0 ? segIdx + 1 : n }); } }} testId={`${t}-addscene`} width="11em" />}
        <TextField key={clip?.id} value={clip?.label ?? (seg ? "" : "")} placeholder={tr("名前", "Name")} width={10} disabled={!clip} testId={`${t}-label`} ariaLabel="scene name" onCommit={(v) => clip && doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, label: v } : { type: "clip", id: clip.id, label: v })} />
        <TextField mono key={`d${clip?.id}${clip?.duration}`} value={clip ? fmt(clip.duration) : ""} placeholder="s" width={6} disabled={!clip} testId={`${t}-duration`} ariaLabel="duration s" title={tr("長さ（秒）", "Length (s)")}
          onCommit={(v) => { const x = Number(v.trim()); if (clip && v.trim() !== "" && Number.isFinite(x) && x > 0) doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, duration: x } : { type: "clip", id: clip.id, duration: x }); }} />
        <StatusButton variant="toggle" on={!!seg?.hold} testId={`${t}-hold`} disabled={!seg} title={tr("Go を待つ（この場面の前で止まる）", "Wait for Go (stops before this scene)")} onClick={() => seg && doEdit({ type: "segment", id: seg.id, hold: !seg.hold })}>{tr("待ち", "Wait")}</StatusButton>
        <ActionButton testId={`${t}-left`} disabled={!seg || segIdx <= 0} title={tr("前へ", "Move earlier")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx - 1 })}>◀</ActionButton>
        <ActionButton testId={`${t}-right`} disabled={!seg || segIdx >= nSeg - 1} title={tr("後ろへ", "Move later")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx + 1 })}>▶</ActionButton>
        <ActionButton testId={`${t}-remove`} disabled={!seg} title={tr("この場面を消す", "Remove this scene")} onClick={() => { if (seg) { doEdit({ type: "removeSegment", id: seg.id }); setSelClip(null); } }}>−</ActionButton>
      </div>}
      {showMarkers && <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
        <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("マーカー", "Marker")}</span>
        <ActionButton testId={`${t}-addmarker`} title={tr("いまの位置にマーカーを足す", "Add a marker at the playhead")} onClick={() => { const n = own.length + 1; const nid = `m${Date.now().toString(36)}${n}`; doEdit({ type: "addCue", id: nid, t: st?.time ?? 0 }); setSelCue(nid); }}>+</ActionButton>
        <ChoiceButton value={cue?.id ?? ""} options={[{ value: "", label: own.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...own.map((q) => ({ value: q.id, label: `${fmt(q.t)} s  ${q.name}` }))]} onChange={(v) => setSelCue(v)} testId={`${t}-cuepick`} width="11em" />
        <TextField key={`n${cue?.id}${cue?.name}`} value={cue?.name ?? ""} placeholder={tr("名前", "Name")} width={10} disabled={!cue} testId={`${t}-cuename`} ariaLabel="marker name" onCommit={(v) => cue && v.trim() !== "" && doEdit({ type: "cue", id: cue.id, name: v.trim() })} />
        <TextField mono key={`t${cue?.id}${cue?.t}`} value={cue ? fmt(cue.t) : ""} placeholder="s" width={6} disabled={!cue} testId={`${t}-cuetime`} ariaLabel="marker time s" title={tr("時刻（秒）", "Time (s)")}
          onCommit={(v) => { const x = Number(v.trim()); if (cue && v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "cue", id: cue.id, t: x }); }} />
        <StatusButton variant="toggle" on={cue?.type === "stop"} testId={`${t}-cuestop`} disabled={!cue} title={tr("停止キュー（着いたら止まる）", "Stop cue (pause on arrival)")} onClick={() => cue && doEdit({ type: "cue", id: cue.id, kind: cue.type === "stop" ? "marker" : "stop" })}>Stop</StatusButton>
        <ActionButton testId={`${t}-cueremove`} disabled={!cue} title={tr("このマーカーを消す", "Remove this marker")} onClick={() => { if (cue) { doEdit({ type: "removeCue", id: cue.id }); setSelCue(""); } }}>−</ActionButton>
        <MonoValue chars={9} testId={`${t}-time`} align="right">{fmt(st?.time ?? 0)} s</MonoValue>
      </div>}
      {showTracks && <>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
          <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("トラック", "Track")}</span>
          <ChoiceButton value={track?.id ?? ""} options={[{ value: "", label: srcComp.tracks.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...srcComp.tracks.map((x) => ({ value: x.id, label: x.name }))]} onChange={(v) => { setSelTrack(v); setSelKey(0); }} testId={`${t}-trackpick`} width="11em" />
          <StatusButton variant="toggle" on={!!track && !track.enabled} testId={`${t}-mute`} disabled={!track} title={tr("ミュート（出力しない）", "Mute (no output)")} onClick={() => track && doEdit({ type: "track", id: track.id, enabled: !track.enabled })}>Mute</StatusButton>
          <StatusButton variant="toggle" on={!!track?.solo} testId={`${t}-solo`} disabled={!track} title={tr("ソロ（ソロのトラックだけ出力）", "Solo (only solo tracks are output)")} onClick={() => track && doEdit({ type: "track", id: track.id, solo: !track.solo })}>Solo</StatusButton>
          <span style={{ flex: 1 }} />
          <span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("ループ", "Loop")}</span>
          <TextField mono key={`li${lr?.[0]}`} value={lr ? fmt(lr[0]) : ""} placeholder="in" width={5} testId={`${t}-loopin`} ariaLabel="loop in s" title={tr("ループの始め（秒）", "Loop in (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "loop", range: [x, lr?.[1] ?? comp.duration] }); }} />
          <TextField mono key={`lo${lr?.[1]}`} value={lr ? fmt(lr[1]) : ""} placeholder="out" width={5} testId={`${t}-loopout`} ariaLabel="loop out s" title={tr("ループの終わり（秒）", "Loop out (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "loop", range: [lr?.[0] ?? 0, x] }); }} />
          <ActionButton testId={`${t}-loopclear`} disabled={!lr} title={tr("ループ範囲を消す", "Clear the loop range")} onClick={() => doEdit({ type: "loop", range: null })}>×</ActionButton>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
          <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("キーフレーム", "Keys")}</span>
          <ActionButton testId={`${t}-addkey`} disabled={track?.kind !== "value"} title={tr("いまの位置にキーを足す（値はいまの値）", "Add a key at the playhead (value as it is now)")} onClick={() => { if (track?.kind === "value") { const tt = st?.time ?? 0; doEdit({ type: "addKey", track: track.id, t: tt, v: sampleValue(track, tt) ?? 0 }); const i = [...track.keys].concat([{ t: tt, v: 0 }]).sort((a, b) => a.t - b.t).findIndex((k) => Math.abs(k.t - tt) < 1e-9); setSelKey(Math.max(0, i)); } }}>+</ActionButton>
          <ChoiceButton value={ki >= 0 ? ki : -1} options={[{ value: -1, label: keys.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...keys.map((k, i) => ({ value: i, label: `${fmt(k.t)} s = ${fmt(k.v)}` }))]} onChange={(v) => setSelKey(Number(v))} testId={`${t}-keypick`} width="11em" />
          <TextField mono key={`kt${track?.id}${ki}${key?.t}`} value={key ? fmt(key.t) : ""} placeholder="s" width={6} disabled={!key} testId={`${t}-keytime`} ariaLabel="key time s" title={tr("時刻（秒）", "Time (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (key && track && v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "key", track: track.id, index: ki, t: x }); }} />
          <TextField mono key={`kv${track?.id}${ki}${key?.v}`} value={key ? fmt(key.v) : ""} placeholder="value" width={7} disabled={!key} testId={`${t}-keyvalue`} ariaLabel="key value" title={tr("値", "Value")}
            onCommit={(v) => { const x = Number(v.trim()); if (key && track && v.trim() !== "" && Number.isFinite(x)) doEdit({ type: "key", track: track.id, index: ki, v: x }); }} />
          <StatusButton variant="toggle" on={key?.interp === "step"} testId={`${t}-keystep`} disabled={!key} title={tr("階段（次のキーまで値を保つ）", "Step (hold the value until the next key)")} onClick={() => key && track && doEdit({ type: "key", track: track.id, index: ki, interp: key.interp === "step" ? "linear" : "step" })}>Step</StatusButton>
          <ActionButton testId={`${t}-keyremove`} disabled={!key} title={tr("このキーを消す", "Remove this key")} onClick={() => { if (key && track) { doEdit({ type: "removeKey", track: track.id, index: ki }); setSelKey(0); } }}>−</ActionButton>
        </div>
      </>}
    </div>}
    {live && (() => { const time = st?.time ?? 0; const nx = [...comp.cues].sort((a, b) => a.t - b.t).find((q) => q.t > time + 1e-6); const left = Math.max(0, (nx ? nx.t : comp.duration) - time);
      return <div data-testid={`${t}-live`} style={{ flex: "0 0 auto", display: "grid", gridTemplateColumns: "minmax(0,1fr) 9em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}>
        <div style={{ display: "flex", gap: "var(--nb-space-1)", minWidth: 0, overflow: "hidden", whiteSpace: "nowrap" }}><span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("次の場面", "Next")}</span><span data-testid={`${t}-live-next`} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{nx ? nx.name : "–"}</span></div>
        <div style={{ display: "flex", gap: "var(--nb-space-1)", alignItems: "center" }}><span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("残り", "Left")}</span><MonoValue chars={7} testId={`${t}-live-left`} align="right">{left.toFixed(1)} s</MonoValue></div>
      </div>; })()}
    <div style={{ flex: 1, minHeight: 0 }}><TimelinePanel composition={comp} time={st?.time ?? 0} playing={!!st?.playing} selectedClip={selClip} clipText={o.clipText} timeFormat={tf} onTimeFormat={o.timeFormatToggle === false ? undefined : setTf} locked={live}
      go={o.transport === false ? undefined : { onGo: () => { if (st?.at) { p.play(id); o.onTransport?.("play", id); } else { p.nextCue(id); o.onTransport?.("cue", id); } bump(); } }}
      loop={o.transport === false || live ? undefined : { on: !!srcComp.loopRange, onToggle: () => doEdit({ type: "loop", range: srcComp.loopRange ? null : [0, comp.duration] }) }} onSelectClip={(c) => { setSelClip(c); o.onSelectClip?.(c); }}
      onReorder={editable ? (cid, to) => { const sq = p.project.compositions.find((c) => c.id === id)!.sequence ?? []; if (sq.some((x) => x.id === cid)) doEdit({ type: "moveSegment", id: cid, to }); } : undefined}
      onSeek={(tt) => { p.goto(tt, id); o.onTransport?.("seek", id); bump(); }}
      onTogglePlay={() => { if (st?.playing) { p.pause(id); o.onTransport?.("pause", id); } else { p.play(id); o.onTransport?.("play", id); } bump(); }}
      onJumpToCue={(cueId) => { const cues = [...comp.cues].sort((a, b) => a.t - b.t); const i = cues.findIndex((c) => c.id === cueId); if (i >= 0) { p.jumpToCue({ index: i + 1 }, id); o.onTransport?.("cue", id); } if (!isSeqCue({ id: cueId } as never)) setSelCue(cueId); bump(); }} /></div>
  </div>;
}
const testIdBase = (o: TimelinePlayerPanelOptions) => o.testId ?? "timeline-player";
