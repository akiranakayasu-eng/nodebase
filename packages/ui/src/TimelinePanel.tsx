import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "./i18n";
import { stepsFor, stepLabel } from "./valueSteps";
import { seriesPalette, timelineLayout } from "./theme";
import { ActionButton, IconButton, StatusButton, ToggleButton } from "./Controls";
import { showContextMenu } from "./commands";
import type { ContextItem } from "./ContextMenu";
import { parseTime, clock, fit, ppsToSlider, overviewResize, rulerGrid, sliderToPps, timecode, timeToX, xToTime, zoomAt, type TimeView } from "./timelineGeometry";
import { EventLaneRow, type TimelineLane } from "./EventLanes";
import { resolve, sampleValue, type Clip, type Composition, type Cue, type ValueTrack } from "../../timeline-core/src";

/**
 * Timeline panel (display + playhead + cue operations), laid out like a show-control timeline (Vezér-style): a transport bar with a big timecode,
 * a track column on the left (colour chip, name, value at the playhead), a ruler with major and minor ticks, a cue row with flags, scene and overlay
 * blocks, value curves with keyframes and a filled area, flag tracks, and an overview strip (a minimap you can drag) at the bottom.
 * It knows nothing about any app: the app gives it a timeline-core Composition and the current time, and handles what the user does (seek, jump to a cue,
 * select a clip, play / pause) through callbacks. Editing comes in a later stage.
 * Layout rule STAB1: every row has a fixed height, the lane count follows the data (not the selection), pop-ups are overlaid, numbers use tabular figures,
 * and time, play state and selection change nothing about where the other parts sit.
 */
export interface TimelinePanelProps {
  composition: Composition;
  time: number;
  playing: boolean;
  onSeek(t: number): void;
  /** Make the time readouts editable: click the length or the frame rate, type, Enter to set (Esc undoes). The position is always editable through `onSeek`. `lengthLocked` (a reason) keeps the length read-only, e.g. when scenes decide it. */
  onSetLength?(s: number): void; onSetFps?(fps: number): void; lengthLocked?: string;
  onJumpToCue(cueId: string): void;
  onTogglePlay(): void;
  onSelectClip?(clipId: string | null): void;
  selectedClip?: string | null;
  /** Text shown for a clip (default: its label or id). Lets the app show a scene's name instead of a reference. */
  clipText?(c: Clip): string;
  /** How times are written in the transport: "sec" (0:01.71, default) or "frames" (min:sec:frame). With `onTimeFormat` a small toggle switches it. */
  timeFormat?: "sec" | "frames";
  onTimeFormat?(f: "sec" | "frames"): void;
  /** A Go button (next scene / continue after a wait) in the transport. Omit to hide. */
  go?: { onGo(): void; disabled?: boolean };
  /** A Loop toggle in the transport (the composition's loop range on / off). Omit to hide. */
  loop?: { on: boolean; onToggle(): void; disabled?: boolean };
  /** Live use: play / pause / rewind and clicks on the ruler are locked (dimmed, they stay in place); only Go works. */
  locked?: boolean;
  /** Right-click on the timeline: on a scene clip, on a marker, or on empty space / the ruler (with the time under the pointer). The host selects the target and opens a menu (`showContextMenu`). */
  onContext?(e: React.MouseEvent, target: { kind: "clip"; id: string } | { kind: "cue"; id: string } | { kind: "empty"; t: number }): void;
  /** Extra items for the "…" menu of the transport (rarely used settings). The Fit and Frames items are always there. */
  moreItems?: ContextItem[];
  /** Scene order by dragging: grab a clip of lane 0 (the scenes) and drop it between others. `toIndex` is the new position in the sequence. Omit to turn dragging off. Lengths, Wait and names stay with the scene; the start times are laid out again with no gaps; markers keep their times. */
  onReorder?(clipId: string, toIndex: number): void;
  /** Extra lanes the app fills (e.g. sound cues and light cues in separate rows on the same time axis), drawn under the scene lanes. See `TimelineLane`. Editing goes through each lane's callbacks. */
  eventLanes?: TimelineLane[];
  /** Tracks that share `group` appear under one expandable row (keys of all children shown together). Dragging that row sideways calls this once, on release, with the children and the shift in seconds (snapped to a frame). Omit to make the row read-only. */
  onShiftGroup?(trackIds: string[], dt: number): void;
  testId?: string;
}
const { row: ROW, ruler: RULER, cueRow: CUE_ROW, labelW: LABEL_W, trackH: TRACK_H, overview: OV_H } = timelineLayout;
const laneColors = seriesPalette;
const line = "var(--nb-border-w) solid var(--nb-line)", softLine = "var(--nb-border-w) solid color-mix(in srgb, var(--nb-line) 55%, transparent)";
const num: React.CSSProperties = { fontVariantNumeric: "tabular-nums" };
const cell: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: LABEL_W, boxSizing: "border-box", zIndex: 1, background: "var(--nb-panel)", borderRight: line, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 var(--nb-space-2) 0 var(--nb-space-3)", overflow: "hidden", color: "var(--nb-muted)" };

export function TimelinePanel({ composition, time, playing, onSeek, onSetLength, onSetFps, lengthLocked, onJumpToCue, onTogglePlay, onSelectClip, selectedClip, clipText, timeFormat = "sec", onTimeFormat, go, loop, locked = false, onContext, moreItems, onReorder, eventLanes, onShiftGroup, testId = "timeline-panel" }: TimelinePanelProps) {
  const r = useMemo(() => resolve(composition), [composition]);
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [view, setView] = useState<TimeView>({ pxPerSec: 40, scroll: 0 });
  const fitted = useRef(false);
  useEffect(() => { const el = body.current; if (!el) return; const ro = new ResizeObserver(() => setWidth(Math.max(120, el.clientWidth - LABEL_W))); ro.observe(el); setWidth(Math.max(120, el.clientWidth - LABEL_W)); return () => ro.disconnect(); }, []);
  useEffect(() => { if (!fitted.current && width > 120) { setView(fit(r.duration, width)); fitted.current = true; } }, [width, r.duration]);
  const lanes = Math.max(1, ...r.clips.map((c) => c.lane + 1));
  const tracks = composition.tracks;
  const trackH = (t: { kind: string }) => (t.kind === "value" ? TRACK_H : ROW);
  // Groups: one header row per group (at its first member), members follow only when the group is open. Closed (default): the header shows all children's keys.
  const [openGroups, setOpenGroups] = useState<string[]>([]); const [gdrag, setGdrag] = useState<{ g: string; dx: number } | null>(null);
  const rows = useMemo(() => { const out: ({ kind: "group"; name: string; ids: string[]; i: number } | { kind: "track"; t: Composition["tracks"][number]; i: number; indent: boolean })[] = []; const seen = new Set<string>();
    tracks.forEach((t, i) => { if (!t.group) { out.push({ kind: "track", t, i, indent: false }); return; } if (seen.has(t.group)) return; seen.add(t.group); const ms = tracks.map((x, k) => [x, k] as const).filter(([x]) => x.group === t.group); out.push({ kind: "group", name: t.group, ids: ms.map(([x]) => x.id), i }); if (openGroups.includes(t.group)) for (const [x, k] of ms) out.push({ kind: "track", t: x, i: k, indent: true }); });
    return out; }, [tracks, openGroups]);
  const nEvt = eventLanes?.length ?? 0;
  const rowsH = (lanes + nEvt) * ROW + rows.reduce((a, rw) => a + (rw.kind === "group" ? ROW : trackH(rw.t)), 0);
  const height = RULER + CUE_ROW + rowsH;
  const xT = (t: number) => LABEL_W + timeToX(view, t);
  // Scene drag (lane 0): the dragged clip follows the pointer (translateX only, nothing else moves); a drop line shows where it will land. Under 4 px it is still a click.
  const [sceneDrag, setSceneDrag] = useState<{ id: string; dx: number; to: number } | null>(null); const suppressClick = useRef(false);
  const lane0 = r.clips.filter((c) => c.lane === 0);
  const dropIndex = (id: string, dx: number): number => { const me = lane0.find((c) => c.id === id); if (!me) return 0; const centre = me.start + me.duration / 2 + dx / view.pxPerSec; return lane0.filter((c) => c.id !== id && c.start + c.duration / 2 < centre).length; };
  const startDrag = (e: React.PointerEvent, id: string) => {
    if (!onReorder || locked || e.button !== 0) return; const x0 = e.clientX; let moved = false;
    const move = (ev: PointerEvent) => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 4) return; moved = true; setSceneDrag({ id, dx, to: dropIndex(id, dx) }); };
    const up = (ev: PointerEvent) => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); if (moved) { suppressClick.current = true; setTimeout(() => { suppressClick.current = false; }, 0); const to = dropIndex(id, ev.clientX - x0); const from = lane0.findIndex((c) => c.id === id); setSceneDrag(null); if (to !== from) onReorder(id, to); } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  // wheel: zoom around the pointer; shift + wheel scrolls sideways. Registered by hand so the page never scrolls or swipes back (vertical scroll of a tall track list uses the scroll bar).
  useEffect(() => {
    const el = body.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.shiftKey && !e.metaKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollHeight > el.clientHeight + 1 && !e.altKey) return; e.preventDefault(); const box = el.getBoundingClientRect(), x = e.clientX - box.left - LABEL_W;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) setView((v) => ({ ...v, scroll: Math.max(0, v.scroll + (e.deltaX || e.deltaY) / v.pxPerSec) })); else setView((v) => zoomAt(v, e.deltaY < 0 ? 1.15 : 1 / 1.15, Math.max(0, x))); };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, []);
  const seekAt = (e: React.PointerEvent) => { const box = body.current!.getBoundingClientRect(); onSeek(Math.min(r.duration, Math.max(0, xToTime(view, e.clientX - box.left - LABEL_W)))); };
  const drag = useRef(false);
  const grid = rulerGrid(view, width), majors = grid.filter((k) => k.major);
  const text = (c: Clip) => (clipText ? clipText(c) : c.label ?? c.id);
  const px = Math.round(xT(time)), visible = px >= LABEL_W;
  const centre = (v: TimeView) => v.scroll + width / 2 / v.pxPerSec;
  const zoom = (f: number) => setView((v) => zoomAt(v, f, Math.max(0, timeToX(v, time))));
  const sorted = [...r.cues].sort((a, b) => a.t - b.t);
  const fps = composition.fps || 30;
  const stamp = (t: number) => (timeFormat === "frames" ? timecode(t, fps) : clock(t, 2));
  const toX = (x: number) => Math.max(LABEL_W, Math.min(LABEL_W + width, x));
  return (
    <div data-testid={testId} style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, color: "var(--nb-fg)", fontSize: "var(--nb-font-body)" }}>
      {/* transport */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", padding: "var(--nb-space-1) var(--nb-space-2)", flex: "none", minHeight: "var(--nb-ctl-h)" }}>
        <IconButton onClick={() => onSeek(0)} disabled={locked} label={tr("先頭へ", "Go to start")} testId={`${testId}-rewind`} icon="⏮" />
        <IconButton onClick={onTogglePlay} disabled={locked} label={playing ? tr("一時停止", "Pause") : tr("再生", "Play")} testId={`${testId}-play`} pressed={playing} icon={playing ? "⏸" : "▶"} />
        <InlineValue testId={`${testId}-clock`} text={stamp(time)} width="8ch" align="right" big disabled={locked}
          title={tr("クリックして位置を入力（秒 18.35 / 0:18.35 / タイムコード 0:18:10 / 550f）。Enter で確定、Esc で戻す", "Click to type the position (seconds 18.35, 0:18.35, timecode 0:18:10, or 550f). Enter sets, Esc undoes")}
          onCommit={(v) => { const x = parseTime(v, fps); if (x === null) return false; onSeek(Math.min(r.duration, Math.max(0, x))); return true; }} />
        <span style={{ ...num, color: "var(--nb-muted)" }}>/</span>
        <InlineValue testId={`${testId}-length`} text={stamp(r.duration)} width="9ch" muted disabled={locked || !onSetLength || !!lengthLocked}
          title={lengthLocked ?? tr("クリックして全体の長さを入力。Enter で確定、Esc で戻す", "Click to type the total length. Enter sets, Esc undoes")}
          onCommit={(v) => { const x = parseTime(v, fps); if (x === null || x <= 0) return false; onSetLength?.(x); return true; }} />
        <InlineValue testId={`${testId}-fps`} text={`${Math.round(fps)} fps`} edit={String(Math.round(fps))} width="6ch" muted disabled={locked || !onSetFps}
          title={tr("クリックしてフレームレートを入力（1〜240）。Enter で確定、Esc で戻す", "Click to type the frame rate (1–240). Enter sets, Esc undoes")}
          onCommit={(v) => { const x = Number(v.replace(/fps/i, "").trim()); if (!Number.isFinite(x) || x < 1 || x > 240) return false; onSetFps?.(x); return true; }} />
        {loop && <ToggleButton on={loop.on} onToggle={loop.onToggle} disabled={loop.disabled} testId={`${testId}-loop`} title={tr("範囲を繰り返す", "Repeat the range")}>Loop</ToggleButton>}
        {go && <ActionButton onClick={go.onGo} disabled={go.disabled} testId={`${testId}-go`} title={tr("次の場面へ進む／待ちを進める（Go）", "Go: next scene / continue after a wait")}>Go</ActionButton>}
        <span style={{ flex: 1 }} />
        <IconButton onClick={() => zoom(1 / 1.5)} label={tr("縮小", "Zoom out")} testId={`${testId}-zoom-out`} icon="−" />
        <input type="range" min={0} max={1} step={0.001} value={ppsToSlider(view.pxPerSec)} aria-label={tr("ズーム", "Zoom")} data-testid={`${testId}-zoom`}
          onChange={(e) => setView((v) => { const c = centre(v), pps = sliderToPps(Number(e.target.value)); return { pxPerSec: pps, scroll: Math.max(0, c - width / 2 / pps) }; })}
          style={{ width: "6rem", height: "var(--nb-ctl-h)", margin: 0, accentColor: "var(--nb-accent)", cursor: "pointer" }} />
        <IconButton onClick={() => zoom(1.5)} label={tr("拡大", "Zoom in")} testId={`${testId}-zoom-in`} icon="＋" />
        <IconButton onClick={(e) => { const r0 = (e.currentTarget as HTMLElement).getBoundingClientRect(); showContextMenu({ clientX: r0.right - 200, clientY: r0.bottom + 2, preventDefault: () => {} }, [
          { id: "fit", label: tr("全体を表示", "Fit to window"), run: () => setView(fit(r.duration, width)) },
          ...(onTimeFormat ? [{ id: "timeformat", label: `${timeFormat === "frames" ? "✓ " : ""}${tr("時刻をコマで表示（分:秒:コマ）", "Show time as frames (min:sec:frame)")}`, run: () => onTimeFormat(timeFormat === "frames" ? "sec" : "frames") }] : []),
          ...(moreItems?.length ? moreItems.map((m, i) => (i === 0 ? { ...m, sep: true } : m)) : [])], tr("タイムライン", "Timeline")); }} label={tr("その他（全体表示・コマ表示…）", "More (fit, frames…)")} testId={`${testId}-more`} icon="⋯" />
      </div>
      <div ref={body} style={{ position: "relative", flex: 1, minHeight: 0, overflowX: "hidden", overflowY: "auto", borderTop: line, background: "var(--nb-bg)" }}>
        <div style={{ position: "relative", height, minHeight: "100%" }} onContextMenu={(e) => { if (!onContext || (e.target as HTMLElement).closest("[data-hit]")) return; const bx = body.current!.getBoundingClientRect(); if (e.clientX - bx.left < LABEL_W) return; onContext(e, { kind: "empty", t: Math.max(0, xToTime(view, e.clientX - bx.left - LABEL_W)) }); }} onPointerDown={(e) => { if (e.button !== 0 || locked) return; if ((e.target as HTMLElement).closest("[data-hit]")) return; if (e.clientX - body.current!.getBoundingClientRect().left < LABEL_W) return; drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); seekAt(e); }}
          onPointerMove={(e) => { if (drag.current) seekAt(e); }} onPointerUp={() => { drag.current = false; }}>
          {/* grid behind everything: minor and major ticks run down through the rows, stop cues as faint poles */}
          <svg width="100%" height={height} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
            {grid.map((k) => <line key={k.t} x1={xT(k.t)} x2={xT(k.t)} y1={k.major ? RULER : RULER + CUE_ROW} y2={height} stroke="var(--nb-line)" strokeWidth="1" opacity={k.major ? 0.55 : 0.2} />)}
            {r.cues.map((q) => <line key={q.id} x1={xT(q.t)} x2={xT(q.t)} y1={RULER} y2={height} stroke={q.type === "stop" ? "var(--nb-accent)" : "var(--nb-muted)"} strokeWidth="1" strokeDasharray="3 3" opacity={0.5} />)}
          </svg>
          {/* ruler + cue row stay on top while the tracks scroll */}
          <div style={{ position: "sticky", top: 0, zIndex: 2, height: RULER + CUE_ROW, background: "var(--nb-bg)" }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: RULER, background: "color-mix(in srgb, var(--nb-fg) 5%, var(--nb-panel))", borderBottom: line }}>
              <span style={{ ...cell, height: RULER, flexDirection: "row", justifyContent: "flex-start", alignItems: "center", fontSize: "var(--nb-font-small)" }}>{composition.name}</span>
              {composition.loopRange && <span aria-hidden="true" style={{ position: "absolute", left: toX(xT(composition.loopRange[0])), width: Math.max(0, toX(xT(composition.loopRange[1])) - toX(xT(composition.loopRange[0]))), top: 0, height: RULER, background: "color-mix(in srgb, var(--nb-accent) 22%, transparent)", borderBottom: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" }} />}
              {grid.map((k) => <span key={k.t} aria-hidden="true" style={{ position: "absolute", left: xT(k.t), bottom: 0, height: k.major ? "55%" : "28%", borderLeft: line, opacity: k.major ? 0.9 : 0.5 }} />)}
              {majors.map((k) => xT(k.t) >= LABEL_W && <span key={k.t} style={{ position: "absolute", left: xT(k.t), top: 0, paddingLeft: 4, lineHeight: `${RULER * 0.6}px`, color: "var(--nb-muted)", ...num, fontSize: "var(--nb-font-small)", whiteSpace: "nowrap" }}>{clock(k.t, view.pxPerSec >= 80 ? 1 : 0)}</span>)}
            </div>
            <div style={{ position: "absolute", left: 0, right: 0, top: RULER, height: CUE_ROW, borderBottom: line }}>
              <span style={{ ...cell, height: CUE_ROW, fontSize: "var(--nb-font-small)" }}>{tr("キュー", "Cues")}</span>
              {/* Marks closer than a mark is wide (a narrow panel, or zoomed out) are merged into one with a count, so no two overlap and nothing is cut in the middle; the tooltip lists the names. */}
              {(() => { const groups: Cue[][] = []; for (const q of sorted) { const g = groups[groups.length - 1]; if (g && xT(q.t) - xT(g[0].t) < CLUSTER_PX) g.push(q); else groups.push([q]); }
                return groups.map((g, i) => { const q = g[0], next = groups[i + 1]?.[0]; const room = (next ? xT(next.t) : Math.max(xT(r.duration), xT(q.t) + 14)) - xT(q.t) - 8;
                  return <CueMark key={q.id} cue={q} extra={g.slice(1)} x={xT(q.t)} x1={xT(loopEnd(q, r.cues, r.duration))} maxW={Math.max(14, room)} min={LABEL_W} onJump={() => onJumpToCue(q.id)} onContext={onContext ? (e) => onContext(e, { kind: "cue", id: q.id }) : undefined} testId={`${testId}-cue-${q.id}`} />; }); })()}
            </div>
          </div>
          {/* scene + overlay lanes */}
          {Array.from({ length: lanes }, (_, lane) => (
            <div key={lane} style={{ position: "relative", height: ROW, borderBottom: softLine }}>
              <span style={{ ...cell, height: ROW, fontSize: "var(--nb-font-small)", borderLeft: `calc(var(--nb-border-w) * 3) solid ${laneColors[lane % laneColors.length]}` }}>{lane === 0 ? tr("シーン", "Scenes") : `${tr("重ね", "Layer")} ${lane}`}</span>
              {r.clips.filter((c) => c.lane === lane).map((c) => {
                const sel = selectedClip === c.id, col = c.color !== undefined ? laneColors[c.color % laneColors.length] : laneColors[lane % laneColors.length], x0 = xT(c.start), w = Math.max(2, c.duration * view.pxPerSec - 1);
                return (
                  <button key={c.id} data-hit data-testid={`${testId}-clip-${c.id}`} data-selected={sel ? "1" : undefined} title={`${text(c)} · ${clock(c.start, 2)}–${clock(c.start + c.duration, 2)}`}
                    onClick={() => { if (suppressClick.current) return; onSelectClip?.(c.id); }} onDoubleClick={() => onSeek(c.start)} onContextMenu={onContext && c.lane === 0 ? (e) => onContext(e, { kind: "clip", id: c.id }) : undefined} onPointerDown={lane === 0 ? (e) => startDrag(e, c.id) : undefined}
                    style={{ position: "absolute", left: x0, width: w, top: 2, height: ROW - 4, ...(sceneDrag?.id === c.id ? { transform: `translateX(${sceneDrag.dx}px)`, zIndex: 6, opacity: 0.85, cursor: "grabbing" } : {}), padding: "0 var(--nb-space-2)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textAlign: "left", font: "inherit", fontSize: "var(--nb-font-small)", cursor: "pointer", boxSizing: "border-box",
                      color: "var(--nb-fg)", background: `linear-gradient(to bottom, color-mix(in srgb, ${col} ${sel ? 60 : 40}%, var(--nb-panel)), color-mix(in srgb, ${col} ${sel ? 46 : 26}%, var(--nb-panel)))`, border: `var(--nb-border-w) solid color-mix(in srgb, ${col} 70%, var(--nb-line))`, borderLeft: `calc(var(--nb-border-w) * 3) solid ${col}`, borderRadius: "var(--nb-radius-sm)",
                      outline: sel ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none", outlineOffset: 0, zIndex: x0 < LABEL_W ? 0 : undefined }}>{text(c)}</button>
                );
              })}
              {sceneDrag && lane === 0 && (() => { const others = lane0.filter((c) => c.id !== sceneDrag.id); const x = sceneDrag.to <= 0 ? (others[0] ? xT(others[0].start) : xT(0)) : xT(others[sceneDrag.to - 1].start + others[sceneDrag.to - 1].duration); return <div aria-hidden data-testid={`${testId}-droplane`} style={{ position: "absolute", left: x - 1, top: 0, width: 0, height: ROW, borderLeft: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", pointerEvents: "none", zIndex: 7 }} />; })()}
            </div>
          ))}
          {/* event lanes the app fills */}
          {eventLanes?.map((l, i) => <EventLaneRow key={l.id} lane={l} index={i} view={view} fps={fps} duration={r.duration} locked={locked} testId={testId} label={cell} />)}
          {/* track rows: value tracks as a filled curve with keyframes, flag tracks as flags */}
          {rows.map((rw) => { if (rw.kind === "group") return <GroupRow key={`g:${rw.name}`} name={rw.name} ids={rw.ids} tracks={tracks} open={openGroups.includes(rw.name)} onToggle={() => setOpenGroups((o) => (o.includes(rw.name) ? o.filter((x) => x !== rw.name) : [...o, rw.name]))} col={laneColors[rw.i % laneColors.length]} xT={xT} view={view} fps={composition.fps} testId={testId} drag={gdrag?.g === rw.name ? gdrag.dx : 0} setDrag={(dx) => setGdrag(dx === null ? null : { g: rw.name, dx })} onShift={onShiftGroup} />;
            const t = rw.t, i = rw.i;
            const h = trackH(t), col = laneColors[i % laneColors.length], val = t.kind === "value" ? sampleValue(t, time) : undefined;
            return (
              <div key={t.id} data-testid={`${testId}-track-${t.id}`} style={{ position: "relative", height: h, opacity: t.enabled ? 1 : 0.45, borderBottom: softLine }}>
                <span title={t.target} style={{ ...cell, height: h, borderLeft: `calc(var(--nb-border-w) * 3) solid ${col}`, ...(rw.indent ? { paddingLeft: "var(--nb-space-5)" } : null) }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-fg)", fontSize: "var(--nb-font-small)" }}>{t.enabled ? "" : "⊘ "}{t.name}</span>
                  {t.kind === "value" ? <span data-testid={`${testId}-readout-${t.id}`} style={{ ...num, color: col, fontSize: "var(--nb-font-small)", display: "block", minWidth: "6ch", ...(stepsFor(t) ? { maxWidth: "6ch", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : null) }} title={val === undefined ? undefined : stepLabel(stepsFor(t), val, (n) => n.toFixed(2))}>{val === undefined ? "—" : stepLabel(stepsFor(t), val, (n) => n.toFixed(2))}</span>
                    : <span style={{ fontSize: "var(--nb-font-small)" }}>{t.flags.length} {tr("個", "flags")}</span>}
                </span>
                <svg width="100%" height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "hidden" }}>
                  {t.kind === "value" ? <ValueCurve t={t} h={h} col={col} view={view} width={width} dur={r.duration} xT={xT} />
                    : t.flags.map((f, j) => <g key={j}><line x1={xT(f.t)} x2={xT(f.t)} y1={4} y2={h - 4} stroke={col} strokeWidth="1.5" /><path d={`M${xT(f.t)} 4 h9 l-3 4 l3 4 h-9 z`} fill={col} /></g>)}
                </svg>
              </div>
            );
          })}
          {/* playhead: a line with a head on the ruler */}
          {visible && <div data-testid={`${testId}-playhead`} style={{ position: "absolute", left: px, top: 0, height, width: 0, borderLeft: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", pointerEvents: "none", zIndex: 3 }}>
            <svg width="12" height="10" aria-hidden="true" style={{ position: "absolute", left: -7, top: 0 }}><path d="M0 0 H12 V4 L6 10 L0 4 Z" fill="var(--nb-accent)" /></svg>
          </div>}
        </div>
      </div>
      {/* overview: the whole composition at a glance; drag the window to scroll */}
      <Overview r={r} view={view} width={width} time={time} setView={setView} testId={`${testId}-overview`} />
    </div>
  );
}
function loopEnd(q: Cue, cues: Cue[], dur: number): number { const n = cues.find((x) => x.t > q.t + 1e-9); return n ? n.t : dur; }

function Overview({ r, view, width, time, setView, testId }: { r: ReturnType<typeof resolve>; view: TimeView; width: number; time: number; setView(f: (v: TimeView) => TimeView): void; testId: string }) {
  const dur = Math.max(r.duration, 0.001), drag = useRef<false | "move" | "start" | "end">(false), grabAt = useRef(0);
  const ox = (t: number) => LABEL_W + (t / dur) * width, spanT = width / view.pxPerSec;
  const winX = ox(view.scroll), winW = Math.max(4, Math.min(width - (winX - LABEL_W), (spanT / dur) * width)), EDGE = 6;
  const tAt = (e: React.PointerEvent) => { const box = (e.currentTarget as HTMLElement).getBoundingClientRect(); return { x: e.clientX - box.left, t: ((e.clientX - box.left - LABEL_W) / width) * dur }; };
  // Drag inside the window (or anywhere else) to move it; drag one of its ends to change how much time is shown (as an editor's time navigator).
  const move = (e: React.PointerEvent) => { const { t } = tAt(e), m = drag.current;
    if (m === "start" || m === "end") setView((v) => overviewResize(v, width, dur, m, t));
    else setView((v) => ({ ...v, scroll: Math.max(0, Math.min(Math.max(0, dur - spanT), t - grabAt.current)) })); };
  const start = (e: React.PointerEvent) => { const { x, t } = tAt(e); drag.current = Math.abs(x - winX) <= EDGE ? "start" : Math.abs(x - (winX + winW)) <= EDGE ? "end" : "move";
    grabAt.current = x > winX && x < winX + winW ? t - view.scroll : spanT / 2; };
  const lanes = Math.max(1, ...r.clips.map((c) => c.lane + 1)), laneH = (OV_H - 8) / lanes;
  return (
    <div data-testid={testId} title={tr("全体表示。枠をドラッグで表示位置、枠の両端をドラッグで表示する幅を変える", "Overview. Drag the window to move it; drag either end to show more or less time")} style={{ flex: "none", position: "relative", height: OV_H, borderTop: line, background: "var(--nb-panel)", cursor: "grab", touchAction: "none" }}
      onPointerDown={(e) => { if (e.button !== 0) return; start(e); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); move(e); }} onPointerMove={(e) => { if (drag.current) move(e); }} onPointerUp={() => { drag.current = false; }}>
      <span style={{ position: "absolute", left: 0, top: 0, width: LABEL_W, height: OV_H, boxSizing: "border-box", padding: "0 var(--nb-space-2) 0 var(--nb-space-3)", display: "flex", alignItems: "center", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)", borderRight: line }}>{tr("全体", "Overview")}</span>
      <svg width="100%" height={OV_H} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0 }}>
        {r.clips.map((c) => <rect key={c.id} x={ox(c.start)} width={Math.max(1, (c.duration / dur) * width - 1)} y={4 + c.lane * laneH} height={Math.max(2, laneH - 2)} rx="1.5" fill={laneColors[c.lane % laneColors.length]} opacity={0.65} />)}
        {r.cues.map((q) => <line key={q.id} x1={ox(q.t)} x2={ox(q.t)} y1={2} y2={OV_H - 2} stroke={q.type === "stop" ? "var(--nb-accent)" : "var(--nb-muted)"} strokeWidth="1" opacity={0.8} />)}
        <rect data-testid={`${testId}-window`} x={winX} width={winW} y={1} height={OV_H - 2} rx="2" fill="var(--nb-accent)" fillOpacity={0.14} stroke="var(--nb-accent)" strokeWidth="1" />
        <line x1={ox(time)} x2={ox(time)} y1={0} y2={OV_H} stroke="var(--nb-accent)" strokeWidth="2" />
        {(["start", "end"] as const).map((k) => { const x = k === "start" ? winX : winX + winW; return <g key={k}>
          <rect x={x - 1.5} width={3} y={4} height={OV_H - 8} rx="1.5" fill="var(--nb-accent)" />
          <rect data-testid={`${testId}-${k}`} x={x - EDGE} width={EDGE * 2} y={0} height={OV_H} fill="transparent" style={{ cursor: "ew-resize" }} /></g>; })}
      </svg>
    </div>
  );
}

const CLUSTER_PX = 18;
function CueMark({ cue, extra = [], x, x1, maxW, min, onJump, onContext, testId }: { cue: Cue; extra?: Cue[]; x: number; x1: number; maxW: number; min: number; onJump(): void; onContext?(e: React.MouseEvent): void; testId: string }) {
  const looping = cue.repeat.mode !== "once", stop = cue.type === "stop";
  const one = `${cue.name}${looping ? (cue.repeat.mode === "loop" ? ` ×${cue.repeat.count}` : " ∞") : ""}`; const label = extra.length ? `${one} +${extra.length}` : one; const tip = extra.length ? [cue, ...extra].map((c) => c.name).join(", ") : label;
  const left = Math.max(min + 2, x - 5);
  return <>
    {looping && <span aria-hidden="true" style={{ position: "absolute", left: Math.max(min, x), width: Math.max(0, x1 - Math.max(min, x)), top: CUE_ROW - 4, height: 3, borderRadius: 2, background: "var(--nb-accent)", opacity: 0.6 }} />}
    <button data-hit data-testid={testId} data-cue-type={cue.type} onContextMenu={onContext} title={`${tip} — ${stop ? tr("停止キュー", "Stop cue") : tr("マーカー", "Marker")}`} onClick={onJump}
      style={{ position: "absolute", left, top: 2, height: CUE_ROW - 6, maxWidth: maxW, padding: "0 var(--nb-space-2)", font: "inherit", fontSize: "var(--nb-font-small)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)", boxSizing: "border-box",
        border: `var(--nb-border-w) solid ${cue.color !== undefined ? laneColors[cue.color % laneColors.length] : stop ? "var(--nb-accent)" : "var(--nb-line)"}`, borderRadius: "var(--nb-radius-sm)", background: stop ? "color-mix(in srgb, var(--nb-accent) 22%, var(--nb-panel))" : "var(--nb-panel)", color: cue.color !== undefined ? laneColors[cue.color % laneColors.length] : stop ? "var(--nb-accent)" : "var(--nb-muted)", whiteSpace: "nowrap" }}>
      <span aria-hidden="true">{stop ? "■" : "◆"}</span><span style={{ color: "var(--nb-fg)", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
    </button>
  </>;
}

/** A value track: filled area under the curve, the curve itself, keyframe diamonds, and faint lines at 0, 50 and 100 %. */
function ValueCurve({ t, h, col, view, width, dur, xT }: { t: ValueTrack; h: number; col: string; view: TimeView; width: number; dur: number; xT(t: number): number }) {
  const PAD = 7, y = (v: number) => h - PAD - v * (h - 2 * PAD);
  const pts = valuePoints(t, view, width, dur);
  const path = pts.map(([t0, v], i) => `${i ? "L" : "M"}${xT(t0)} ${y(v)}`).join(" ");
  let lo = Infinity, hi = -Infinity; for (const k of t.keys) { lo = Math.min(lo, k.v); hi = Math.max(hi, k.v); } const span = hi - lo || 1;
  const x0 = pts.length ? xT(pts[0][0]) : 0, x1 = pts.length ? xT(pts[pts.length - 1][0]) : 0;
  return <>
    {[0, 0.5, 1].map((g) => <line key={g} x1={LABEL_W} x2="100%" y1={y(g)} y2={y(g)} stroke="var(--nb-line)" strokeWidth="1" opacity={g === 0.5 ? 0.25 : 0.4} strokeDasharray={g === 0.5 ? "2 4" : undefined} />)}
    {pts.length > 1 && <path d={`${path} L${x1} ${h - PAD} L${x0} ${h - PAD} Z`} fill={col} opacity={0.16} />}
    {pts.length > 1 && <path d={path} fill="none" stroke={col} strokeWidth="1.75" strokeLinejoin="round" />}
    {t.keys.map((k, i) => { const cx = xT(k.t); if (cx < LABEL_W - 4 || cx > LABEL_W + width + 4) return null; const cy = y((k.v - lo) / span);
      return <path key={i} d={`M${cx} ${cy - 4.5} l4.5 4.5 l-4.5 4.5 l-4.5 -4.5 z`} fill="var(--nb-panel)" stroke={col} strokeWidth="1.75" />; })}
  </>;
}
/** Sample points of a value track over the visible range, normalised to 0–1 by the track's own min/max. Key times (and just before a step key) are included so corners stay sharp. */
function valuePoints(tr_: ValueTrack, v: TimeView, width: number, dur: number): [number, number][] {
  if (!tr_.keys.length) return [];
  let lo = Infinity, hi = -Infinity; for (const k of tr_.keys) { lo = Math.min(lo, k.v); hi = Math.max(hi, k.v); }
  const span = hi - lo || 1, n = Math.max(2, Math.min(400, Math.floor(width / 3))), t0 = Math.max(0, v.scroll), t1 = Math.min(dur, xToTime(v, width)), ts = new Set<number>();
  for (let i = 0; i <= n; i++) ts.add(t0 + ((t1 - t0) * i) / n);
  for (const k of tr_.keys) if (k.t >= t0 && k.t <= t1) { ts.add(k.t); ts.add(Math.max(t0, k.t - 1e-6)); }
  const out: [number, number][] = [];
  for (const t of [...ts].sort((a, b) => a - b)) { const s = sampleValue(tr_, t); if (s !== undefined) out.push([t, (s - lo) / span]); }
  return out;
}

/** A value that reads as text and becomes a field of the SAME size when clicked, so nothing around it moves. Enter sets, Esc undoes; a value that cannot be read keeps the field open and marked. */
function InlineValue({ text, edit, width, align, big, muted, disabled, title, testId, onCommit }: { text: string; edit?: string; width: string; align?: "right"; big?: boolean; muted?: boolean; disabled?: boolean; title: string; testId: string; onCommit(v: string): boolean }) {
  const [on, setOn] = useState(false); const [v, setV] = useState(""); const [bad, setBad] = useState(false); const ref = useRef<HTMLInputElement>(null);
  const font: React.CSSProperties = { ...num, fontSize: big ? "calc(var(--nb-font-body) * 1.35)" : "var(--nb-font-body)", fontWeight: big ? 600 : undefined, letterSpacing: big ? "0.02em" : undefined, width, boxSizing: "border-box", textAlign: align ?? "left", display: "inline-flex", alignItems: "center", justifyContent: align === "right" ? "flex-end" : "flex-start", height: "var(--nb-ctl-h)", minHeight: 24, padding: 0, margin: 0, border: 0, background: "transparent", };
  useEffect(() => { if (on) { ref.current?.focus(); ref.current?.select(); } }, [on]);
  const done = (ok: boolean) => { if (ok) { setOn(false); setBad(false); } else setBad(true); };
  if (on) return <input ref={ref} data-testid={testId} value={v} aria-label={title} aria-invalid={bad || undefined} onChange={(e) => { setV(e.target.value); setBad(false); }} onBlur={() => { if (!bad) done(onCommit(v)); setOn(false); setBad(false); }}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(onCommit(v)); } else if (e.key === "Escape") { e.preventDefault(); setOn(false); setBad(false); } e.stopPropagation(); }}
    style={{ ...font, color: "var(--nb-fg)", background: "var(--nb-panel)", outline: `calc(var(--nb-border-w) * 2) solid ${bad ? "var(--nb-warn)" : "var(--nb-accent)"}`, borderRadius: "var(--nb-radius-sm)", fontFamily: "inherit" }} />;
  return <button type="button" data-testid={testId} disabled={disabled} title={title} onClick={() => { setV(edit ?? text); setOn(true); }}
    style={{ ...font, color: muted ? "var(--nb-muted)" : "var(--nb-fg)", cursor: disabled ? "default" : "text", fontFamily: "inherit", textDecoration: "none" }}>{text}</button>;
}

/** The header row of a group of tracks: ▸/▾ to open, the children's keys drawn together, and a sideways drag that shifts all of them (committed once, on release). */
function GroupRow({ name, ids, tracks, open, onToggle, col, xT, view, fps, testId, drag, setDrag, onShift }: { name: string; ids: string[]; tracks: Composition["tracks"]; open: boolean; onToggle(): void; col: string; xT(t: number): number; view: TimeView; fps: number; testId: string; drag: number; setDrag(dx: number | null): void; onShift?(ids: string[], dt: number): void }) {
  const times = useMemo(() => { const set = new Map<number, number>(); for (const t of tracks) if (ids.includes(t.id)) for (const x of t.kind === "value" ? t.keys.map((k) => k.t) : t.flags.map((f) => f.t)) set.set(Math.round(x * 1000), x); return [...set.values()].sort((a, b) => a - b); }, [tracks, ids]);
  const down = (e: React.PointerEvent) => { if (!onShift || e.button !== 0) return; e.stopPropagation(); const x0 = e.clientX; let moved = false; // window listeners (the ruler/body may capture the pointer too)
    const mv = (ev: PointerEvent) => { const dx = ev.clientX - x0; if (Math.abs(dx) > 3) moved = true; if (moved) setDrag(dx); };
    const up = (ev: PointerEvent) => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); setDrag(null); if (!moved) return; const dt = Math.round(((ev.clientX - x0) / view.pxPerSec) * fps) / fps; if (dt) onShift(ids, dt); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); };
  return <div data-testid={`${testId}-group-${name}`} style={{ position: "relative", height: ROW, borderBottom: softLine, background: "color-mix(in srgb, var(--nb-panel) 60%, transparent)" }}>
    <button type="button" data-testid={`${testId}-group-toggle-${name}`} aria-expanded={open} title={open ? tr("グループを閉じる", "Close group") : tr("グループを開く", "Open group")} onClick={onToggle} style={{ ...cell, height: ROW, cursor: "pointer", font: "inherit", textAlign: "left", flexDirection: "row", alignItems: "center", gap: "var(--nb-space-1)", color: "var(--nb-fg)", borderLeft: `calc(var(--nb-border-w) * 3) solid ${col}`, borderTop: 0, borderBottom: 0 }}>
      <span aria-hidden>{open ? "▾" : "▸"}</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--nb-font-small)", fontWeight: 600 }}>{name}</span><span style={{ marginLeft: "auto", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>{ids.length}</span></button>
    <svg width="100%" height={ROW} onPointerDown={down} style={{ position: "absolute", left: 0, top: 0, overflow: "hidden", cursor: onShift ? "ew-resize" : "default", touchAction: "none" }} data-testid={`${testId}-group-keys-${name}`}>
      <g style={{ transform: `translateX(${drag}px)` }}>{times.map((t) => <path key={t} d={`M${xT(t)} ${ROW / 2 - 5} l5 5 l-5 5 l-5 -5 z`} fill={col} opacity={0.9} />)}</g>
    </svg>
  </div>;
}
