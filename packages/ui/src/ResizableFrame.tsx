// A picture frame the person can resize by dragging its bottom-right corner (or with the arrow keys on the corner): used for the camera pictures in the Inputs panel.
// Fixed 4:3, never wider than its row; the size is kept per frame id (localStorage). Only this frame changes size, and only while the person drags: nothing else moves by itself.
import { useRef, useState } from "react";
import { tr } from "./i18n";

const MIN_REM = 8, STEP_REM = 1;
const rootPx = () => (typeof window === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
const key = (id: string) => `nodebase.ui.frame.${id}`;
const load = (id: string, d: number): number => { try { const v = Number(JSON.parse(window.localStorage.getItem(key(id)) ?? "null")); return Number.isFinite(v) && v >= MIN_REM ? v : d; } catch { return d; } };

export function ResizableFrame({ id, defaultRem = 13.333, testId, children }: { id: string; defaultRem?: number; testId?: string; children: React.ReactNode }) {
  const [w, setW] = useState(() => load(id, defaultRem)); const box = useRef<HTMLDivElement>(null); const drag = useRef<{ x: number; w: number } | null>(null);
  const maxRem = () => { const p = box.current?.parentElement; return p ? Math.max(MIN_REM, p.clientWidth / rootPx()) : 60; };
  const set = (v: number, keep = true) => { const n = Math.round(Math.min(maxRem(), Math.max(MIN_REM, v)) * 10) / 10; setW(n); if (keep) { try { window.localStorage.setItem(key(id), JSON.stringify(n)); } catch { /* ignore */ } } };
  return <div style={{ display: "flex", justifyContent: "center" }}>
    <div ref={box} data-testid={testId} style={{ position: "relative", width: `${w}rem`, maxWidth: "100%", aspectRatio: "4 / 3", background: "var(--nb-bg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", overflow: "hidden", flex: "0 0 auto" }}>
      {children}
      <div role="slider" tabIndex={0} aria-label={tr("画像の大きさ", "Picture size")} aria-valuemin={MIN_REM} aria-valuemax={Math.round(maxRem())} aria-valuenow={Math.round(w)} data-testid={testId ? `${testId}-grip` : undefined}
        title={tr("ドラッグで大きさを変える（ダブルクリックで元に戻す）", "Drag to resize (double-click to reset)")}
        onPointerDown={(e) => { drag.current = { x: e.clientX, w }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) set(drag.current.w + (e.clientX - drag.current.x) / rootPx(), false); }}
        onPointerUp={() => { if (drag.current) { drag.current = null; set(w); } }}
        onDoubleClick={() => set(defaultRem)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); set(w + STEP_REM); } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); set(w - STEP_REM); } else if (e.key === "Home") { e.preventDefault(); set(defaultRem); } }}
        style={{ position: "absolute", right: 0, bottom: 0, width: "1rem", height: "1rem", cursor: "nwse-resize", touchAction: "none", background: "linear-gradient(135deg, transparent 50%, var(--nb-line) 50%, var(--nb-line) 62%, transparent 62%, transparent 74%, var(--nb-line) 74%)" }} />
    </div>
  </div>;
}
