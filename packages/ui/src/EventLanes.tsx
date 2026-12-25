import { useRef, useState } from "react";
import { tr } from "./i18n";
import { seriesPalette, timelineLayout } from "./theme";
import { timeToX, xToTime, clock, type TimeView } from "./timelineGeometry";

/**
 * Event lanes: extra rows of the timeline panel that the APP fills (e.g. one lane of sound cues and one of light cues) on the same time axis.
 * The base knows nothing about what an item is: the app gives ids, times and names, may draw an item itself (`renderItem`) and is told about edits (`onChange`).
 * Drag an item to move it, drag the right edge of a bar to change its length, double-click an empty spot to add (`onAdd`), right-click for the app's menu.
 */
export interface TimelineLaneItem { id: string; t: number; /** Length in seconds. Omit for a point (a diamond with its label). */ duration?: number; label?: string; /** A palette index (number) or any CSS colour (string). Default: the lane colour. */ color?: number | string }
export interface TimelineLane {
  id: string; name: string; color?: number | string; items: TimelineLaneItem[];
  /** Default true. false = shown only. */
  editable?: boolean; selectedId?: string | null;
  /** Draw an item yourself. `box` is the size in px; the base still handles dragging, selecting and the outline. */
  renderItem?(item: TimelineLaneItem, box: { w: number; h: number }): React.ReactNode;
  /** Called once when a drag ends (not on every move). `patch` holds the new `t` and / or `duration` (seconds, snapped to the frame). */
  onChange?(itemId: string, patch: { t?: number; duration?: number }): void;
  onAdd?(t: number): void; onSelect?(id: string | null): void;
  onContext?(e: React.MouseEvent, target: { kind: "item"; id: string } | { kind: "empty"; t: number }): void;
}
const { row: ROW, labelW: LABEL_W } = timelineLayout;
const colour = (c: number | string | undefined, fallback: string) => (typeof c === "string" ? c : typeof c === "number" ? seriesPalette[c % seriesPalette.length] : fallback);
const line = "var(--nb-border-w) solid color-mix(in srgb, var(--nb-line) 55%, transparent)";
const HANDLE = 6;

export function EventLaneRow({ lane, index, view, fps, duration, locked, testId, label }: { lane: TimelineLane; index: number; view: TimeView; fps: number; duration: number; locked: boolean; testId: string; label: React.CSSProperties }) {
  const base = colour(lane.color, seriesPalette[(index + 3) % seriesPalette.length]);
  const edit = lane.editable !== false && !locked;
  const [drag, setDrag] = useState<{ id: string; t: number; duration?: number } | null>(null);
  const suppress = useRef(false); const lastDown = useRef<{ t: number; x: number } | null>(null);
  const snap = (t: number) => Math.max(0, Math.min(duration, Math.round(t * fps) / fps));
  const start = (e: React.PointerEvent, it: TimelineLaneItem, mode: "move" | "size") => {
    if (e.button !== 0) return; lane.onSelect?.(it.id); if (!edit) return; e.stopPropagation();
    const x0 = e.clientX, t0 = it.t, d0 = it.duration ?? 0; let moved = false; let cur: { id: string; t: number; duration?: number } = { id: it.id, t: t0, duration: it.duration };
    const move = (ev: PointerEvent) => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; const dt = dx / view.pxPerSec;
      cur = mode === "move" ? { id: it.id, t: snap(t0 + dt), duration: it.duration } : { id: it.id, t: t0, duration: Math.max(1 / fps, Math.round((d0 + dt) * fps) / fps) }; setDrag(cur); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setDrag(null);
      if (!moved) return; suppress.current = true; setTimeout(() => { suppress.current = false; }, 0);
      if (mode === "move" && cur.t !== t0) lane.onChange?.(it.id, { t: cur.t }); else if (mode === "size" && cur.duration !== d0) lane.onChange?.(it.id, { duration: cur.duration }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return (
    <div data-testid={`${testId}-lane-${lane.id}`} style={{ position: "relative", height: ROW, borderBottom: line }}
      onPointerDownCapture={(e) => { // a double press on an empty spot adds (pointer events, because the panel's own press-to-seek captures the pointer, so a native dblclick never reaches the lane)
        if (e.button !== 0 || !edit || !lane.onAdd || (e.target as HTMLElement).closest("[data-hit]")) return; const bx = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (e.clientX - bx.left < LABEL_W) return;
        const now = e.timeStamp, last = lastDown.current; lastDown.current = { t: now, x: e.clientX };
        if (last && now - last.t < 450 && Math.abs(e.clientX - last.x) < 5) { lastDown.current = null; lane.onAdd(snap(xToTime(view, e.clientX - bx.left - LABEL_W))); } }}
      onContextMenu={lane.onContext ? (e) => { if ((e.target as HTMLElement).closest("[data-hit]")) return; const bx = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (e.clientX - bx.left < LABEL_W) return; lane.onContext!(e, { kind: "empty", t: snap(xToTime(view, e.clientX - bx.left - LABEL_W)) }); } : undefined}>
      <span title={lane.name} style={{ ...label, height: ROW, fontSize: "var(--nb-font-small)", borderLeft: `calc(var(--nb-border-w) * 3) solid ${base}` }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-fg)" }}>{lane.name}</span></span>
      {lane.items.map((it) => {
        const d = drag?.id === it.id ? drag : null, t = d ? d.t : it.t, dur = d ? d.duration : it.duration, sel = lane.selectedId === it.id, col = colour(it.color, base);
        const x0 = LABEL_W + timeToX(view, t), w = dur === undefined ? 0 : Math.max(6, dur * view.pxPerSec - 1), tip = `${it.label ?? it.id} · ${clock(t, 2)}${dur !== undefined ? `–${clock(t + dur, 2)}` : ""}`;
        const outline = sel ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none";
        if (dur === undefined) {
          const W = 120;
          return <button key={it.id} data-hit data-testid={`${testId}-item-${lane.id}-${it.id}`} data-selected={sel ? "1" : undefined} title={tip} onPointerDown={(e) => start(e, it, "move")} onContextMenu={lane.onContext ? (e) => lane.onContext!(e, { kind: "item", id: it.id }) : undefined}
            onClick={() => { if (!suppress.current) lane.onSelect?.(it.id); }}
            style={{ position: "absolute", left: x0 - 8, top: 2, height: ROW - 4, minWidth: 24, maxWidth: W, boxSizing: "border-box", padding: "0 var(--nb-space-2) 0 0", display: "flex", alignItems: "center", gap: 2, background: "transparent", border: "none", font: "inherit", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)", cursor: edit ? "grab" : "pointer", whiteSpace: "nowrap", overflow: "hidden", outline, borderRadius: "var(--nb-radius-sm)", zIndex: drag?.id === it.id ? 6 : x0 < LABEL_W ? 0 : undefined }}>
            {lane.renderItem ? lane.renderItem(it, { w: W, h: ROW - 4 }) : <><svg width="16" height="16" aria-hidden="true" style={{ flex: "none" }}><path d="M8 1 L15 8 L8 15 L1 8 Z" fill={col} stroke="var(--nb-bg)" strokeWidth="1" /></svg><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{it.label ?? it.id}</span></>}
          </button>;
        }
        return <div key={it.id} role="button" tabIndex={0} data-hit data-testid={`${testId}-item-${lane.id}-${it.id}`} data-selected={sel ? "1" : undefined} title={tip} onPointerDown={(e) => start(e, it, "move")} onContextMenu={lane.onContext ? (e) => lane.onContext!(e, { kind: "item", id: it.id }) : undefined}
          onClick={() => { if (!suppress.current) lane.onSelect?.(it.id); }}
          style={{ position: "absolute", left: x0, width: w, top: 2, height: ROW - 4, boxSizing: "border-box", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", padding: "0 var(--nb-space-2)", fontSize: "var(--nb-font-small)", lineHeight: `${ROW - 4 - 2}px`, color: "var(--nb-fg)", cursor: edit ? "grab" : "pointer",
            background: `linear-gradient(to bottom, color-mix(in srgb, ${col} ${sel ? 60 : 40}%, var(--nb-panel)), color-mix(in srgb, ${col} ${sel ? 46 : 26}%, var(--nb-panel)))`, border: `var(--nb-border-w) solid color-mix(in srgb, ${col} 70%, var(--nb-line))`, borderLeft: `calc(var(--nb-border-w) * 3) solid ${col}`, borderRadius: "var(--nb-radius-sm)", outline, zIndex: drag?.id === it.id ? 6 : x0 < LABEL_W ? 0 : undefined }}>
          {lane.renderItem ? lane.renderItem(it, { w, h: ROW - 4 }) : (it.label ?? it.id)}
          {edit && <span data-hit data-testid={`${testId}-size-${lane.id}-${it.id}`} aria-label={tr("長さを変える", "Resize")} onPointerDown={(e) => start(e, it, "size")} style={{ position: "absolute", right: 0, top: 0, width: HANDLE, height: "100%", cursor: "ew-resize", background: `color-mix(in srgb, ${col} 55%, transparent)` }} />}
        </div>;
      })}
    </div>
  );
}
