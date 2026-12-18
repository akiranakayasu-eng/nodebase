import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "./i18n";
import { seriesPalette, timelineLayout } from "./theme";
import { ActionButton, StatusButton } from "./Controls";
import { clampPps, clock, fit, rulerTicks, timeToX, xToTime, zoomAt, type TimeView } from "./timelineGeometry";
import { resolve, sampleValue, type Clip, type Composition, type Cue } from "../../timeline-core/src";

/**
 * Timeline panel (display + playhead + cue operations). It knows nothing about any app: the app gives it a timeline-core Composition and the current time,
 * and handles what the user does (seek, jump to a cue, select a clip, play / pause) through callbacks. Editing comes in a later stage.
 * Layout rule STAB1: every row has a fixed height, the lane count follows the data (not the selection), pop-ups are overlaid, numbers use tabular figures.
 */
export interface TimelinePanelProps {
  composition: Composition;
  time: number;
  playing: boolean;
  onSeek(t: number): void;
  onJumpToCue(cueId: string): void;
  onTogglePlay(): void;
  onSelectClip?(clipId: string | null): void;
  selectedClip?: string | null;
  /** Text shown for a clip (default: its label or id). Lets the app show a scene's name instead of a reference. */
  clipText?(c: Clip): string;
  testId?: string;
}
const { row: ROW, ruler: RULER, cueRow: CUE_ROW, labelW: LABEL_W } = timelineLayout;
const laneColors = seriesPalette;

export function TimelinePanel({ composition, time, playing, onSeek, onJumpToCue, onTogglePlay, onSelectClip, selectedClip, clipText, testId = "timeline-panel" }: TimelinePanelProps) {
  const r = useMemo(() => resolve(composition), [composition]);
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [view, setView] = useState<TimeView>({ pxPerSec: 40, scroll: 0 });
  const fitted = useRef(false);
  useEffect(() => { const el = body.current; if (!el) return; const ro = new ResizeObserver(() => setWidth(Math.max(120, el.clientWidth - LABEL_W))); ro.observe(el); setWidth(Math.max(120, el.clientWidth - LABEL_W)); return () => ro.disconnect(); }, []);
  useEffect(() => { if (!fitted.current && width > 120) { setView(fit(r.duration, width)); fitted.current = true; } }, [width, r.duration]);
  const lanes = Math.max(1, ...r.clips.map((c) => c.lane + 1));
  const tracks = composition.tracks;
  const height = RULER + CUE_ROW + lanes * ROW + tracks.length * ROW;
  const xT = (t: number) => LABEL_W + timeToX(view, t);
  // wheel: zoom around the pointer; shift + wheel scrolls sideways. Registered by hand so the page never scrolls or swipes back.
  useEffect(() => {
    const el = body.current; if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const box = el.getBoundingClientRect(), x = e.clientX - box.left - LABEL_W;
      if (e.shiftKey) setView((v) => ({ ...v, scroll: Math.max(0, v.scroll + (e.deltaY || e.deltaX) / v.pxPerSec)})); else setView((v) => zoomAt(v, e.deltaY < 0 ? 1.15 : 1 / 1.15, Math.max(0, x))); };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, []);
  const seekAt = (e: React.PointerEvent) => { const box = body.current!.getBoundingClientRect(); onSeek(Math.min(r.duration, Math.max(0, xToTime(view, e.clientX - box.left - LABEL_W)))); };
  const drag = useRef(false);
  const ticks = rulerTicks(view, width);
  const text = (c: Clip) => (clipText ? clipText(c) : c.label ?? c.id);
  const px = Math.round(xT(time));
  const zoom = (f: number) => setView((v) => zoomAt(v, f, Math.max(0, timeToX(v, time))));
  return (
    <div data-testid={testId} style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, color: "var(--nb-fg)", fontSize: "var(--nb-font-body)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", padding: "var(--nb-space-1) var(--nb-space-2)", flex: "none", minHeight: "var(--nb-ctl-h)" }}>
        <StatusButton variant="default" onClick={onTogglePlay} testId={`${testId}-play`} labels={[tr("再生", "Play"), tr("一時停止", "Pause")]}>{playing ? tr("一時停止", "Pause") : tr("再生", "Play")}</StatusButton>
        <span data-testid={`${testId}-clock`} style={{ fontVariantNumeric: "tabular-nums", display: "inline-block", minWidth: "7ch", textAlign: "right" }}>{clock(time, 2)}</span>
        <span style={{ color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", display: "inline-block", minWidth: "9ch" }}>/ {clock(r.duration, 1)}</span>
        <span style={{ flex: 1 }} />
        <ActionButton onClick={() => zoom(1 / 1.5)} title={tr("縮小", "Zoom out")} testId={`${testId}-zoom-out`}>−</ActionButton>
        <ActionButton onClick={() => zoom(1.5)} title={tr("拡大", "Zoom in")} testId={`${testId}-zoom-in`}>＋</ActionButton>
        <ActionButton onClick={() => setView(fit(r.duration, width))} testId={`${testId}-fit`}>{tr("全体", "Fit")}</ActionButton>
      </div>
      <div ref={body} style={{ position: "relative", flex: 1, minHeight: 0, overflow: "hidden", borderTop: "var(--nb-border-w) solid var(--nb-line)" }}>
        <div style={{ position: "relative", height }} onPointerDown={(e) => { if (e.button !== 0) return; if ((e.target as HTMLElement).closest("[data-hit]")) return; drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); seekAt(e); onSelectClip?.(null); }}
          onPointerMove={(e) => { if (drag.current) seekAt(e); }} onPointerUp={() => { drag.current = false; }}>
          {/* ruler */}
          <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: RULER, borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
            {ticks.map((k) => <span key={k.t} style={{ position: "absolute", left: xT(k.t), top: 0, height: RULER, borderLeft: "var(--nb-border-w) solid var(--nb-line)", paddingLeft: 3, color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", lineHeight: `${RULER}px` }}>{clock(k.t, view.pxPerSec >= 200 ? 2 : view.pxPerSec >= 20 ? 1 : 0)}</span>)}
          </div>
          {/* cue row */}
          <div style={{ position: "absolute", left: 0, right: 0, top: RULER, height: CUE_ROW }}>
            <span style={{ position: "absolute", left: 4, color: "var(--nb-muted)", lineHeight: `${CUE_ROW}px` }}>{tr("キュー", "Cues")}</span>
            {r.cues.map((q) => <CueMark key={q.id} cue={q} x={xT(q.t)} x1={xT(loopEnd(q, r.cues, r.duration))} onJump={() => onJumpToCue(q.id)} testId={`${testId}-cue-${q.id}`} />)}
          </div>
          {/* clip lanes */}
          {Array.from({ length: lanes }, (_, lane) => (
            <div key={lane} style={{ position: "absolute", left: 0, right: 0, top: RULER + CUE_ROW + lane * ROW, height: ROW, borderBottom: "var(--nb-border-w) solid color-mix(in srgb, var(--nb-line) 50%, transparent)" }}>
              <span style={{ position: "absolute", left: 4, color: "var(--nb-muted)", lineHeight: `${ROW}px` }}>{lane === 0 ? tr("シーン", "Scenes") : `${tr("重ね", "Layer")} ${lane}`}</span>
              {r.clips.filter((c) => c.lane === lane).map((c) => (
                <button key={c.id} data-hit data-testid={`${testId}-clip-${c.id}`} data-selected={selectedClip === c.id ? "1" : undefined} title={`${text(c)} · ${clock(c.start, 2)}–${clock(c.start + c.duration, 2)}`}
                  onClick={() => onSelectClip?.(c.id)} onDoubleClick={() => onSeek(c.start)}
                  style={{ position: "absolute", left: xT(c.start), width: Math.max(2, c.duration * view.pxPerSec - 1), top: 2, height: ROW - 4, padding: "0 var(--nb-space-1)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textAlign: "left", font: "inherit", cursor: "pointer", boxSizing: "border-box",
                    color: "var(--nb-fg)", background: `color-mix(in srgb, ${laneColors[lane % laneColors.length]} ${selectedClip === c.id ? 55 : 32}%, var(--nb-panel))`, border: `var(--nb-border-w) solid ${selectedClip === c.id ? "var(--nb-accent)" : laneColors[lane % laneColors.length]}`, borderRadius: "var(--nb-radius-sm)" }}>{text(c)}</button>
              ))}
            </div>
          ))}
          {/* track rows: value tracks as a line, flag tracks as ticks */}
          {tracks.map((t, i) => (
            <div key={t.id} data-testid={`${testId}-track-${t.id}`} style={{ position: "absolute", left: 0, right: 0, top: RULER + CUE_ROW + lanes * ROW + i * ROW, height: ROW, opacity: t.enabled ? 1 : 0.45, borderBottom: "var(--nb-border-w) solid color-mix(in srgb, var(--nb-line) 50%, transparent)" }}>
              <span style={{ position: "absolute", left: 4, width: LABEL_W - 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)", lineHeight: `${ROW}px` }} title={t.target}>{t.name}</span>
              <svg width="100%" height={ROW} style={{ position: "absolute", left: 0, top: 0, overflow: "hidden" }}>
                {t.kind === "value" ? <polyline fill="none" stroke={laneColors[i % laneColors.length]} strokeWidth="1.5" points={valuePoints(t, view, width, r.duration).map(([t0, v]) => `${xT(t0)},${ROW - 3 - v * (ROW - 6)}`).join(" ")} />
                  : t.flags.map((f, j) => <line key={j} x1={xT(f.t)} x2={xT(f.t)} y1={3} y2={ROW - 3} stroke={laneColors[i % laneColors.length]} strokeWidth="2" />)}
              </svg>
            </div>
          ))}
          {/* playhead */}
          <div data-testid={`${testId}-playhead`} style={{ position: "absolute", left: px, top: 0, height, width: 0, borderLeft: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", pointerEvents: "none" }} />
        </div>
      </div>
    </div>
  );
}
function loopEnd(q: Cue, cues: Cue[], dur: number): number { const n = cues.find((x) => x.t > q.t + 1e-9); return n ? n.t : dur; }
function CueMark({ cue, x, x1, onJump, testId }: { cue: Cue; x: number; x1: number; onJump(): void; testId: string }) {
  const looping = cue.repeat.mode !== "once", stop = cue.type === "stop";
  const label = `${cue.name}${looping ? (cue.repeat.mode === "loop" ? ` ×${cue.repeat.count}` : " ∞") : ""}`;
  return <>
    {looping && <span style={{ position: "absolute", left: x, width: Math.max(0, x1 - x), top: CUE_ROW - 4, height: 3, background: "var(--nb-accent)", opacity: 0.6 }} />}
    <button data-hit data-testid={testId} data-cue-type={cue.type} title={`${label} — ${stop ? tr("停止キュー", "Stop cue") : tr("マーカー", "Marker")}`} onClick={onJump}
      style={{ position: "absolute", left: x - 5, top: 1, height: CUE_ROW - 4, padding: 0, font: "inherit", fontSize: "inherit", cursor: "pointer", border: 0, background: "transparent", color: stop ? "var(--nb-accent)" : "var(--nb-muted)", whiteSpace: "nowrap" }}>
      <span aria-hidden="true">{stop ? "■" : "◆"}</span><span style={{ marginLeft: 3, color: "var(--nb-fg)" }}>{label}</span>
    </button>
  </>;
}
/** Sample points of a value track over the visible range, normalised to 0–1 by the track's own min/max. */
function valuePoints(tr_: { keys: { t: number; v: number }[] } & Parameters<typeof sampleValue>[0], v: TimeView, width: number, dur: number): [number, number][] {
  if (!tr_.keys.length) return [];
  let lo = Infinity, hi = -Infinity; for (const k of tr_.keys) { lo = Math.min(lo, k.v); hi = Math.max(hi, k.v); }
  const span = hi - lo || 1, n = Math.max(2, Math.min(400, Math.floor(width / 3))), t0 = Math.max(0, v.scroll), t1 = Math.min(dur, xToTime(v, width)), out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n, s = sampleValue(tr_, t); if (s !== undefined) out.push([t, (s - lo) / span]); }
  return out;
}

