import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { stepsFor, stepAt, stepLabel, subscribeValueSteps, valueStepsVersion } from "./valueSteps";
import { reactPanel } from "./reactPanel";
import { TimelinePanel } from "./TimelinePanel";
import type { TimelineLane } from "./EventLanes";
import { resolve, isSeqCue, SEQ_PREFIX, sampleValue, type Clip, type Player, type TimelineEdit } from "../../timeline-core/src";
import type { ContextItem } from "./ContextMenu";
import { ActionButton, ChoiceButton, MonoValue, Section, StatusButton, TextField } from "./Controls";
import { commandItems, notifyCommands, registerCommand, showContextMenu } from "./commands";
import { tr } from "./i18n";
import { GraphEditor } from "./GraphEditor";
import { useGraphSelection } from "./GraphPanel";

/** What was right-clicked in the Cues band: a scene (`id` = its id), a marker (`id`), or empty space (`t` = the time there). */
export type TimelineContextTarget = { kind: "scene"; id: string } | { kind: "marker"; id: string } | { kind: "empty"; t: number };
export interface TimelinePlayerPanelOptions {
  /** Event lanes the app fills (e.g. sound cues and light cues as separate rows on the same time axis). Called on every redraw, so return the current data; after `onChange` of a lane the panel redraws. See `TimelineLane`. */
  eventLanes?(): TimelineLane[];
  /** Items the APP adds to the right-click menu (after the built-in ones, below a separator): e.g. a per-scene setting. May have `children` (a submenu). Called each time the menu opens. */
  contextItems?(target: TimelineContextTarget): ContextItem[];
  /** The player that runs the show. Its project holds the compositions (the app saves them, e.g. in `app.<appId>`). Something else advances it (see createPlayerClock). */
  player: Player;
  /** Which composition to show (default: the player's current one). */
  comp?(): string;
  /** Called after the panel moved the playhead, started / paused or jumped to a cue, so the app can send events or save. */
  onTransport?(what: "seek" | "play" | "pause" | "cue", compId: string): void;
  clipText?(c: Clip): string;
  onSelectClip?(clipId: string | null): void;
  /** Show the edit strip (scenes: add / length / Go-wait / name / order / remove; markers: add at the playhead / name / time / stop / remove). Default true; false = view only; `{ tracks: false }` leaves out the track / keyframe / loop rows. */
  /** Show the "Graph" strip in the edit area (default true). Set false when the app registers `graphPanel` (a separate panel) instead. */
  graph?: boolean;
  edit?: boolean | { scenes?: boolean; markers?: boolean; tracks?: boolean };
  /** The scenes the app can put on the timeline (for "+ Scene"). Without it "+ Scene" is not shown. */
  scenes?(): { id: string; name: string }[];
  /** Called after the panel edited the composition (the Player already holds the change), so the app can save. */
  onEdit?(compId: string, e: TimelineEdit): void;
  /** How times are written: "sec" (0:01.71, default) or "frames" (min:sec:frame). A small toggle in the transport lets the user switch. */
  timeFormat?: "sec" | "frames";
  /** Show Go (next scene / continue after a Go-wait) and Loop (the loop range on / off) in the transport. Default true. */
  transport?: boolean;
  /** Show the Loop toggle beside Play even when `transport` is false (or hide it when true). Default: follows `transport`. */
  loop?: boolean;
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
interface Act { seg: { id: string; hold?: boolean } | undefined; segIdx: number; nSeg: number; cue: { id: string; type: string } | undefined; kind: "scene" | "marker" | null; showScenes: boolean; showMarkers: boolean; editable: boolean; hasSeq: boolean; scenes: { id: string; name: string }[]; add(v: string): void; addMarkerAt(t: number): void; move(d: number): void; toggleWait(): void; toggleStop(): void; remove(): void; go(): void; toggleLoop(): void; isLoop(): boolean ; moveTo(first: boolean): void; duplicate(): void; focusField(f: "name" | "length"): void; setColor(c: number | null): void; playHere(t?: number): void; startOf(): number | undefined; color(): number | undefined }
const SERIES_NAMES: [string, string][] = [["青", "Blue"], ["琥珀", "Amber"], ["紫", "Purple"], ["赤", "Red"], ["青緑", "Teal"], ["緑", "Green"]];
const fmt = (v: number) => String(Number(v.toFixed(3)));
function PlayerView({ o }: { o: TimelinePlayerPanelOptions }) {
  const [, bump] = useReducer((x: number) => x + 1, 0); const [tf, setTf] = useState<"sec" | "frames">(o.timeFormat ?? "sec"); const p = o.player; const [selClip, setSelClip] = useState<string | null>(null); const [selCue, setSelCue] = useState<string>(""); const [selTrack, selKey, setSelTrack, setSelKey] = useGraphSelection(o.player); // shared with the Graph panel
  useEffect(() => { const t = setInterval(bump, 50); return () => clearInterval(t); }, []);
  const id = o.comp?.() ?? p.state.current; const comp = p.comp(id); const st = p.state.comps[id];
  const live = !!o.live; const editable = o.edit !== false && !live; const parts = typeof o.edit === "object" ? o.edit : {}; const showScenes = parts.scenes !== false, showMarkers = parts.markers !== false, showTracks = parts.tracks !== false; const t = testIdBase(o);
  const doEdit = (e: TimelineEdit) => { p.edit(id, e); o.onEdit?.(id, e); bump(); };
  const r = resolve(p.project.compositions.find((c) => c.id === id)!);
  const clip = r.clips.find((c) => c.id === selClip); const seg = clip && clip.lane === 0 ? p.project.compositions.find((c) => c.id === id)!.sequence?.find((s) => s.id === clip.id) : undefined;
  const segIdx = seg ? (p.project.compositions.find((c) => c.id === id)!.sequence ?? []).findIndex((s) => s.id === seg.id) : -1; const nSeg = p.project.compositions.find((c) => c.id === id)!.sequence?.length ?? 0;
  const own = comp.cues.filter((q) => !isSeqCue(q)); const cue = own.find((q) => q.id === selCue);
  const scenes = o.scenes?.() ?? [];
  const [kind, setKind] = useState<"scene" | "marker" | null>(null);
  const R = useRef<Act>(null as never);
  const newId = (pre: string) => `${pre}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  R.current = {
    seg, segIdx, nSeg, cue, kind, showScenes, showMarkers, editable, hasSeq: !!o.scenes, scenes,
    add: (v) => {
      if (v === "marker") { const nid = newId("m"); doEdit({ type: "addCue", id: nid, t: Math.max(0, st?.time ?? 0), name: `Marker ${own.length + 1}` }); setSelCue(nid); setKind("marker"); }
      else if (v.startsWith("scene:")) { const nid = newId(v.slice(6) + "-"); doEdit({ type: "addSegment", id: nid, ref: v.slice(6), duration: 5, ...(segIdx >= 0 ? { index: segIdx + 1 } : {}) }); setSelClip(nid); setKind("scene"); }
    },
    addMarkerAt: (tt) => { const nid = newId("m"); doEdit({ type: "addCue", id: nid, t: Math.max(0, tt), name: `Marker ${own.length + 1}` }); setSelCue(nid); setKind("marker"); },
    move: (d) => { if (seg) doEdit({ type: "moveSegment", id: seg.id, to: segIdx + d }); },
    toggleWait: () => { if (seg) doEdit({ type: "segment", id: seg.id, hold: !seg.hold }); },
    toggleStop: () => { if (cue) doEdit({ type: "cue", id: cue.id, kind: cue.type === "stop" ? "marker" : "stop" }); },
    remove: () => { if (kind === "scene" && seg) { doEdit({ type: "removeSegment", id: seg.id }); setSelClip(null); setKind(null); } else if (kind === "marker" && cue) { doEdit({ type: "removeCue", id: cue.id }); setSelCue(""); setKind(null); } },
    go: () => { if (st?.at) { p.play(id); o.onTransport?.("play", id); } else { p.nextCue(id); o.onTransport?.("cue", id); } bump(); },
    toggleLoop: () => { const sc = p.project.compositions.find((c) => c.id === id)!; doEdit({ type: "loop", range: sc.loopRange ? null : [0, comp.duration] }); },
    isLoop: () => !!p.project.compositions.find((c) => c.id === id)?.loopRange,
    moveTo: (first) => { if (seg) doEdit({ type: "moveSegment", id: seg.id, to: first ? 0 : nSeg - 1 }); },
    duplicate: () => {
      if (kind === "scene" && seg) { const sg = p.project.compositions.find((c) => c.id === id)!.sequence!.find((x) => x.id === seg.id)!; const nid = newId(sg.ref + "-"); doEdit({ type: "addSegment", id: nid, ref: sg.ref, duration: sg.duration, label: sg.label, hold: sg.hold, color: sg.color, index: segIdx + 1 }); setSelClip(nid); }
      else if (kind === "marker" && cue) { const nid = newId("m"); doEdit({ type: "addCue", id: nid, t: cue.t + 1, name: `${cue.name} copy`, kind: cue.type, color: (cue as { color?: number }).color }); setSelCue(nid); }
    },
    focusField: (f) => { const tid = kind === "scene" ? (f === "name" ? `${t}-label` : `${t}-duration`) : `${t}-cuename`; setTimeout(() => { const el = document.querySelector<HTMLInputElement>(`[data-testid="${tid}"]`); el?.focus(); el?.select?.(); }, 0); },
    setColor: (c) => { if (kind === "scene" && seg) doEdit({ type: "segment", id: seg.id, color: c }); else if (kind === "marker" && cue) doEdit({ type: "cue", id: cue.id, color: c }); },
    playHere: (tt) => { const at = tt ?? (kind === "scene" && seg ? r.clips.find((x) => x.id === seg.id)?.start : kind === "marker" ? cue?.t : undefined); if (at === undefined) return; p.goto(at, id); p.play(id); o.onTransport?.("seek", id); o.onTransport?.("play", id); bump(); },
    startOf: () => (seg ? r.clips.find((x) => x.id === seg.id)?.start : undefined),
    color: () => (kind === "scene" ? r.clips.find((x) => x.id === seg?.id)?.color : (cue as { color?: number } | undefined)?.color),
  };
  const selKey2 = `${kind}|${selClip}|${selCue}|${editable}`;
  useEffect(() => { notifyCommands(); }, [selKey2, nSeg, own.length]);
  useEffect(() => {
    const A = () => R.current; const sceneOn = () => !!A().editable && A().showScenes; const markOn = () => !!A().editable && A().showMarkers;
    const off = [
      registerCommand({ id: "timeline.addMarker", menu: "Timeline", group: 0, ja: "マーカーを足す（いまの位置）", en: "Add marker at playhead", accelerator: "CmdOrCtrl+Shift+M", enabled: markOn, run: () => A().add("marker") }),
      registerCommand({ id: "timeline.moveEarlier", menu: "Timeline", group: 1, ja: "場面を前へ", en: "Move scene earlier", enabled: () => sceneOn() && A().kind === "scene" && A().segIdx > 0, run: () => A().move(-1) }),
      registerCommand({ id: "timeline.moveLater", menu: "Timeline", group: 1, ja: "場面を後ろへ", en: "Move scene later", enabled: () => sceneOn() && A().kind === "scene" && A().segIdx >= 0 && A().segIdx < A().nSeg - 1, run: () => A().move(1) }),
      registerCommand({ id: "timeline.toggleWait", menu: "Timeline", group: 1, ja: "Go を待つ（場面）", en: "Wait for Go (scene)", enabled: () => sceneOn() && A().kind === "scene" && !!A().seg, checked: () => !!A().seg?.hold, run: () => A().toggleWait() }),
      registerCommand({ id: "timeline.toggleStop", menu: "Timeline", group: 1, ja: "停止キューにする（マーカー）", en: "Stop cue (marker)", enabled: () => markOn() && A().kind === "marker" && !!A().cue, checked: () => A().cue?.type === "stop", run: () => A().toggleStop() }),
      registerCommand({ id: "timeline.remove", menu: "Timeline", group: 1, ja: "選んだ場面・マーカーを消す", en: "Remove selected scene / marker", accelerator: "CmdOrCtrl+Backspace", enabled: () => !!A().editable && ((A().kind === "scene" && !!A().seg) || (A().kind === "marker" && !!A().cue)), run: () => A().remove() }),
      registerCommand({ id: "timeline.moveFirst", menu: "Timeline", group: 1, ja: "場面を先頭へ", en: "Move scene to first", enabled: () => sceneOn() && A().kind === "scene" && A().segIdx > 0, run: () => A().moveTo(true) }),
      registerCommand({ id: "timeline.moveLast", menu: "Timeline", group: 1, ja: "場面を最後へ", en: "Move scene to last", enabled: () => sceneOn() && A().kind === "scene" && A().segIdx >= 0 && A().segIdx < A().nSeg - 1, run: () => A().moveTo(false) }),
      registerCommand({ id: "timeline.duplicate", menu: "Timeline", group: 1, ja: "複製", en: "Duplicate", accelerator: "CmdOrCtrl+D", enabled: () => !!A().editable && ((A().kind === "scene" && !!A().seg && A().showScenes) || (A().kind === "marker" && !!A().cue && A().showMarkers)), run: () => A().duplicate() }),
      registerCommand({ id: "timeline.rename", menu: "Timeline", group: 1, ja: "名前を変える", en: "Rename", enabled: () => !!A().editable && ((A().kind === "scene" && !!A().seg) || (A().kind === "marker" && !!A().cue)), run: () => A().focusField("name") }),
      registerCommand({ id: "timeline.length", menu: "Timeline", group: 1, ja: "長さを変える（場面）", en: "Set length (scene)", enabled: () => sceneOn() && A().kind === "scene" && !!A().seg, run: () => A().focusField("length") }),
      ...SERIES_NAMES.map((nm, i) => registerCommand({ id: `timeline.color.${i}`, menu: "Timeline", group: 1, ja: `色: ${nm[0]}`, en: `Colour: ${nm[1]}`, enabled: () => !!A().editable && ((A().kind === "scene" && !!A().seg) || (A().kind === "marker" && !!A().cue)), checked: () => A().color() === i, run: () => A().setColor(i) })),
      registerCommand({ id: "timeline.color.none", menu: "Timeline", group: 1, ja: "色: 既定", en: "Colour: default", enabled: () => !!A().editable && ((A().kind === "scene" && !!A().seg) || (A().kind === "marker" && !!A().cue)), checked: () => A().color() === undefined, run: () => A().setColor(null) }),
      registerCommand({ id: "timeline.playHere", menu: "Timeline", group: 2, ja: "ここから再生", en: "Play from here", enabled: () => (A().kind === "scene" && !!A().seg) || (A().kind === "marker" && !!A().cue), run: () => A().playHere() }),
      registerCommand({ id: "timeline.go", menu: "Timeline", group: 2, ja: "Go（次の場面へ）", en: "Go (next scene)", run: () => A().go() }),
      registerCommand({ id: "timeline.loop", menu: "Timeline", group: 2, ja: "ループ", en: "Loop", checked: () => A().isLoop(), run: () => A().toggleLoop() }),
    ];
    return () => off.forEach((f) => f());
  }, []);
  const sceneAddIds = scenes.map((s) => `timeline.addScene.${s.id}`);
  useEffect(() => {
    const off = scenes.map((s) => registerCommand({ id: `timeline.addScene.${s.id}`, menu: "Timeline", group: 0, ja: `場面を足す: ${s.name}`, en: `Add scene: ${s.name}`, enabled: () => !!R.current.editable && R.current.showScenes, run: () => R.current.add(`scene:${s.id}`) }));
    return () => off.forEach((f) => f());
  }, [sceneAddIds.join("|")]);
  const onContext = (e: React.MouseEvent, tg: { kind: "clip"; id: string } | { kind: "cue"; id: string } | { kind: "empty"; t: number }) => {
    if (!editable || live) return;
    const appItems = (tgt: TimelineContextTarget): ContextItem[] => { const a = o.contextItems?.(tgt) ?? []; return a.map((x, i) => (i === 0 ? { ...x, sep: true } : x)); };
    const grp = (idp: string, label: string, ids: (string | null)[]) => ({ id: idp, label, run() {}, children: commandItems(ids), disabled: !commandItems(ids).some((x) => !x.disabled) });
    const colors = (idp: string) => grp(idp, tr("色", "Colour"), [...SERIES_NAMES.map((_, i) => `timeline.color.${i}`), null, "timeline.color.none"]);
    const sceneId = tg.kind === "cue" && isSeqCue({ id: tg.id } as never) ? tg.id.slice(SEQ_PREFIX.length) : tg.kind === "clip" ? tg.id : null;
    if (sceneId) { const sq = p.project.compositions.find((c) => c.id === id)?.sequence ?? []; setSelClip(sceneId); o.onSelectClip?.(sceneId); setKind("scene"); R.current = { ...R.current, kind: "scene", seg: sq.find((x) => x.id === sceneId), segIdx: sq.findIndex((x) => x.id === sceneId) }; notifyCommands();
      showContextMenu(e, [
        ...commandItems(["timeline.playHere", "timeline.toggleWait", "timeline.rename", "timeline.length", "timeline.duplicate"]),
        grp("moveGroup", tr("移動", "Move"), ["timeline.moveEarlier", "timeline.moveLater", "timeline.moveFirst", "timeline.moveLast"]), colors("colorGroup"),
        { id: "addMarkerHere", label: tr("ここにマーカーを足す", "Add marker here"), run: () => R.current.addMarkerAt(R.current.startOf() ?? 0), disabled: !showMarkers, sep: true },
        ...(scenes.length ? [{ id: "addSceneGroup", label: tr("場面を足す", "Add scene"), run() {}, disabled: !showScenes, children: commandItems(sceneAddIds) }] : []),
        ...commandItems(["timeline.remove"]).map((x) => ({ ...x, sep: true, danger: true })), ...appItems({ kind: "scene", id: sceneId })], tr("場面", "Scene")); }
    else if (tg.kind === "cue") { setSelCue(tg.id); setKind("marker"); R.current = { ...R.current, kind: "marker", cue: own.find((q) => q.id === tg.id) }; notifyCommands();
      showContextMenu(e, [
        ...commandItems(["timeline.playHere", "timeline.toggleStop", "timeline.rename", "timeline.duplicate"]), colors("colorGroup"),
        { id: "addMarkerHere", label: tr("ここにマーカーを足す", "Add marker here"), run: () => R.current.addMarkerAt((R.current.cue as { t?: number } | undefined)?.t ?? 0), disabled: !showMarkers, sep: true },
        ...commandItems(["timeline.remove"]).map((x) => ({ ...x, sep: true, danger: true })), ...appItems({ kind: "marker", id: tg.id })], tr("マーカー", "Marker")); }
    else { const tt = (tg as { t: number }).t; showContextMenu(e, [{ id: "playFromHere", label: tr("ここから再生", "Play from here"), run: () => R.current.playHere(tt) }, { id: "addMarkerHere", label: tr("ここにマーカーを足す", "Add marker here"), run: () => R.current.addMarkerAt(tt), disabled: !showMarkers },
      ...(scenes.length ? [{ id: "addSceneGroup", label: tr("場面を足す", "Add scene"), run() {}, disabled: !showScenes, children: commandItems(sceneAddIds) }] : []),
      ...commandItems(["timeline.go", "timeline.loop"]).map((x, i) => (i === 0 ? { ...x, sep: true } : x)), ...appItems({ kind: "empty", t: tt })], tr("タイムライン", "Timeline")); }
  };
  const moreItems = commandItems(["timeline.addMarker", ...sceneAddIds, null, "timeline.go", "timeline.loop"]);
  const srcComp = p.project.compositions.find((c) => c.id === id)!; const track = srcComp.tracks.find((x) => x.id === selTrack) ?? undefined; useSyncExternalStore(subscribeValueSteps, valueStepsVersion, valueStepsVersion); const steps = stepsFor(track); const keys = track?.kind === "value" ? [...track.keys].sort((a, b) => a.t - b.t) : []; const key = keys[Math.min(selKey, keys.length - 1)]; const ki = key ? keys.indexOf(key) : -1; const lr = srcComp.loopRange;
  return <div data-testid={t} style={{ position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    {editable && <div data-testid={`${t}-edit`} style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      {(showScenes || showMarkers) && <div data-testid={`${t}-selrow`} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
        <ChoiceButton value="" options={[{ value: "", label: "+ " + tr("足す…", "Add…") }, ...(showMarkers ? [{ value: "marker", label: tr("マーカー（いまの位置）", "Marker at the playhead") }] : []), ...(showScenes && o.scenes ? scenes.map((s) => ({ value: `scene:${s.id}`, label: tr("場面: ", "Scene: ") + s.name })) : [])]} onChange={(v) => R.current.add(String(v))} testId={`${t}-add`} width="9em" />
        <span style={{ color: "var(--nb-muted)", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{kind === "scene" && clip ? tr("場面", "Scene") : kind === "marker" && cue ? tr("マーカー", "Marker") : ""}</span>
        {kind === "scene" && clip && showScenes ? <>
          <TextField key={clip?.id} value={clip?.label ?? (seg ? "" : "")} placeholder={tr("名前", "Name")} width={10} disabled={!clip} testId={`${t}-label`} ariaLabel="scene name" onCommit={(v) => clip && doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, label: v } : { type: "clip", id: clip.id, label: v })} />
          <TextField mono key={`d${clip?.id}${clip?.duration}`} value={clip ? fmt(clip.duration) : ""} placeholder="s" width={6} disabled={!clip} testId={`${t}-duration`} ariaLabel="duration s" title={tr("長さ（秒）", "Length (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (clip && v.trim() !== "" && Number.isFinite(x) && x > 0) doEdit(clip.lane === 0 ? { type: "segment", id: clip.id, duration: x } : { type: "clip", id: clip.id, duration: x }); }} />
          <StatusButton variant="toggle" on={!!seg?.hold} testId={`${t}-hold`} disabled={!seg} title={tr("Go を待つ（この場面の前で止まる）", "Wait for Go (stops before this scene)")} onClick={() => seg && doEdit({ type: "segment", id: seg.id, hold: !seg.hold })}>{tr("待ち", "Wait")}</StatusButton>
          <ActionButton testId={`${t}-left`} disabled={!seg || segIdx <= 0} title={tr("前へ", "Move earlier")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx - 1 })}>◀</ActionButton>
          <ActionButton testId={`${t}-right`} disabled={!seg || segIdx >= nSeg - 1} title={tr("後ろへ", "Move later")} onClick={() => seg && doEdit({ type: "moveSegment", id: seg.id, to: segIdx + 1 })}>▶</ActionButton>
          <ActionButton testId={`${t}-remove`} disabled={!seg} title={tr("この場面を消す", "Remove this scene")} onClick={() => { if (seg) { doEdit({ type: "removeSegment", id: seg.id }); setSelClip(null); } }}>−</ActionButton>
        </> : kind === "marker" && cue && showMarkers ? <>
          <TextField key={`n${cue?.id}${cue?.name}`} value={cue?.name ?? ""} placeholder={tr("名前", "Name")} width={10} disabled={!cue} testId={`${t}-cuename`} ariaLabel="marker name" onCommit={(v) => cue && v.trim() !== "" && doEdit({ type: "cue", id: cue.id, name: v.trim() })} />
          <TextField mono key={`t${cue?.id}${cue?.t}`} value={cue ? fmt(cue.t) : ""} placeholder="s" width={6} disabled={!cue} testId={`${t}-cuetime`} ariaLabel="marker time s" title={tr("時刻（秒）", "Time (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (cue && v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "cue", id: cue.id, t: x }); }} />
          <StatusButton variant="toggle" on={cue?.type === "stop"} testId={`${t}-cuestop`} disabled={!cue} title={tr("停止キュー（着いたら止まる）", "Stop cue (pause on arrival)")} onClick={() => cue && doEdit({ type: "cue", id: cue.id, kind: cue.type === "stop" ? "marker" : "stop" })}>Stop</StatusButton>
          <ActionButton testId={`${t}-cueremove`} disabled={!cue} title={tr("このマーカーを消す", "Remove this marker")} onClick={() => { if (cue) { doEdit({ type: "removeCue", id: cue.id }); setSelCue(""); } }}>−</ActionButton>
        </> : <span data-testid={`${t}-hint`} style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tr("場面・マーカーを選ぶ（右クリックでメニュー）", "Select a scene or marker (right-click for the menu)")}</span>}
      </div>}
      {showTracks && o.graph !== false && <Section title={tr("グラフ", "Graph")} defaultOpen={false} testId={`${t}-graph`}>
        <GraphEditor testId={`${t}-ge`} tracks={srcComp.tracks.filter((x): x is Extract<typeof x, { kind: "value" }> => x.kind === "value")} duration={comp.duration} time={st?.time ?? 0} selTrack={track?.id ?? ""} selKey={selKey} onSelect={(tid, i) => { setSelTrack(tid); setSelKey(i); }} onEdit={doEdit} />
      </Section>}
      {showTracks && <Section title={tr("トラックとループ", "Tracks & loop")} defaultOpen={false} testId={`${t}-tracks`}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
          <span style={{ color: "var(--nb-muted)", width: "4.5em", flex: "0 0 auto", fontSize: "var(--nb-font-1)" }}>{tr("トラック", "Track")}</span>
          <ChoiceButton value={track?.id ?? ""} options={[{ value: "", label: srcComp.tracks.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...srcComp.tracks.map((x) => ({ value: x.id, label: x.name }))]} onChange={(v) => { setSelTrack(v); setSelKey(0); }} testId={`${t}-trackpick`} width="11em" />
          <TextField key={`gr${track?.id}${track?.group}`} value={track?.group ?? ""} placeholder={tr("グループ", "Group")} width={7} disabled={!track} testId={`${t}-group`} ariaLabel="track group" title={tr("グループ名（同じ名前のトラックを 1 つの段にまとめる。空で解除）", "Group name (tracks with the same name share one row; empty leaves)")}
            onCommit={(v) => track && doEdit({ type: "track", id: track.id, group: v.trim() || null })} />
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
          <ChoiceButton value={ki >= 0 ? ki : -1} options={[{ value: -1, label: keys.length ? tr("選ぶ…", "Pick…") : tr("なし", "None") }, ...keys.map((k, i) => ({ value: i, label: `${fmt(k.t)} s = ${stepLabel(steps, k.v, fmt)}` }))]} onChange={(v) => setSelKey(Number(v))} testId={`${t}-keypick`} width="11em" />
          <TextField mono key={`kt${track?.id}${ki}${key?.t}`} value={key ? fmt(key.t) : ""} placeholder="s" width={6} disabled={!key} testId={`${t}-keytime`} ariaLabel="key time s" title={tr("時刻（秒）", "Time (s)")}
            onCommit={(v) => { const x = Number(v.trim()); if (key && track && v.trim() !== "" && Number.isFinite(x) && x >= 0) doEdit({ type: "key", track: track.id, index: ki, t: x }); }} />
          {steps ? <ChoiceButton value={key ? (stepAt(steps, key.v)?.value ?? -1e9) : -1e9} disabled={!key} testId={`${t}-keyvalue`} width="7em" options={[...(key && !stepAt(steps, key.v) ? [{ value: -1e9, label: fmt(key.v) }] : []), ...(!key ? [{ value: -1e9, label: "—" }] : []), ...steps.map((x) => ({ value: x.value, label: tr(x.ja, x.en) }))]} onChange={(v) => { const x = Number(v); if (key && track && Number.isFinite(x) && x > -1e8) doEdit({ type: "key", track: track.id, index: ki, v: x }); }} />
          : <TextField mono key={`kv${track?.id}${ki}${key?.v}`} value={key ? fmt(key.v) : ""} placeholder="value" width={7} disabled={!key} testId={`${t}-keyvalue`} ariaLabel="key value" title={tr("値", "Value")}
            onCommit={(v) => { const x = Number(v.trim()); if (key && track && v.trim() !== "" && Number.isFinite(x)) doEdit({ type: "key", track: track.id, index: ki, v: x }); }} />}
          <StatusButton variant="toggle" on={key?.interp === "step"} testId={`${t}-keystep`} disabled={!key} title={tr("階段（次のキーまで値を保つ）", "Step (hold the value until the next key)")} onClick={() => key && track && doEdit({ type: "key", track: track.id, index: ki, interp: key.interp === "step" ? "linear" : "step" })}>Step</StatusButton>
          <ActionButton testId={`${t}-keyremove`} disabled={!key} title={tr("このキーを消す", "Remove this key")} onClick={() => { if (key && track) { doEdit({ type: "removeKey", track: track.id, index: ki }); setSelKey(0); } }}>−</ActionButton>
        </div>
      </Section>}
    </div>}
    {live && (() => { const time = st?.time ?? 0; const nx = [...comp.cues].sort((a, b) => a.t - b.t).find((q) => q.t > time + 1e-6); const left = Math.max(0, (nx ? nx.t : comp.duration) - time);
      return <div data-testid={`${t}-live`} style={{ flex: "0 0 auto", display: "grid", gridTemplateColumns: "minmax(0,1fr) 9em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}>
        <div style={{ display: "flex", gap: "var(--nb-space-1)", minWidth: 0, overflow: "hidden", whiteSpace: "nowrap" }}><span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("次の場面", "Next")}</span><span data-testid={`${t}-live-next`} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{nx ? nx.name : "–"}</span></div>
        <div style={{ display: "flex", gap: "var(--nb-space-1)", alignItems: "center" }}><span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("残り", "Left")}</span><MonoValue chars={7} testId={`${t}-live-left`} align="right">{left.toFixed(1)} s</MonoValue></div>
      </div>; })()}
    <div style={{ flex: 1, minHeight: 0 }}><TimelinePanel onShiftGroup={editable ? (ids, dt) => doEdit({ type: "shiftKeys", tracks: ids, dt }) : undefined} eventLanes={o.eventLanes?.().map((l) => ({ ...l, onChange: l.onChange ? (id, patch) => { l.onChange!(id, patch); bump(); } : undefined, onAdd: l.onAdd ? (t) => { l.onAdd!(t); bump(); } : undefined, onSelect: l.onSelect ? (id) => { l.onSelect!(id); bump(); } : undefined }))} composition={comp} time={st?.time ?? 0} playing={!!st?.playing} selectedClip={selClip} clipText={o.clipText} timeFormat={tf} onTimeFormat={o.timeFormatToggle === false ? undefined : setTf} locked={live}
      go={o.transport === false ? undefined : { onGo: () => { if (st?.at) { p.play(id); o.onTransport?.("play", id); } else { p.nextCue(id); o.onTransport?.("cue", id); } bump(); } }}
      loop={!(o.loop ?? o.transport !== false) || live ? undefined : { on: !!srcComp.loopRange, onToggle: () => doEdit({ type: "loop", range: srcComp.loopRange ? null : [0, comp.duration] }) }} onSelectClip={(c) => { setSelClip(c); if (c) setKind("scene"); o.onSelectClip?.(c); }} onContext={editable && !live ? onContext : undefined} moreItems={moreItems}
      onReorder={editable ? (cid, to) => { const sq = p.project.compositions.find((c) => c.id === id)!.sequence ?? []; if (sq.some((x) => x.id === cid)) doEdit({ type: "moveSegment", id: cid, to }); } : undefined}
      onSetLength={editable ? (len) => doEdit({ type: "comp", duration: len }) : undefined} onSetFps={editable ? (f) => doEdit({ type: "comp", fps: f }) : undefined} lengthLocked={srcComp.sequence?.length ? tr("全体の長さは場面の合計で決まります（場面の長さを変えてください）", "The total length is the sum of the scenes (change a scene length)") : undefined}
      onSeek={(tt) => { p.goto(tt, id); o.onTransport?.("seek", id); bump(); }}
      onTogglePlay={() => { if (st?.playing) { p.pause(id); o.onTransport?.("pause", id); } else { p.play(id); o.onTransport?.("play", id); } bump(); }}
      onJumpToCue={(cueId) => { const cues = [...comp.cues].sort((a, b) => a.t - b.t); const i = cues.findIndex((c) => c.id === cueId); if (i >= 0) { p.jumpToCue({ index: i + 1 }, id); o.onTransport?.("cue", id); } if (!isSeqCue({ id: cueId } as never)) { setSelCue(cueId); setKind("marker"); } bump(); }} /></div>
  </div>;
}
const testIdBase = (o: TimelinePlayerPanelOptions) => o.testId ?? "timeline-player";
