// Pen notes over a hand-drawn view (for example a 3D viewport): draw with the left button while the pen is on, erase, clear, and copy the
// view with the notes to the clipboard as a picture. The app gives the view's box and the canvas under it; this file knows nothing else about the view.
// Other buttons, the wheel and the trackpad still reach the view while the pen is on, so the view can be turned between strokes.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionButton, ToggleButton } from "./Controls";
import { useLang } from "./i18n";
import { sketchPoint, sketchExtend, sketchErase, sketchDraw, type SketchStroke } from "./sketch";

export interface DomSketchOptions {
  /** The view's box: strokes are drawn over it and its left-button presses become strokes while the pen is on. */ host: HTMLElement;
  /** The canvas under the notes that goes into the copied picture (a WebGL canvas must keep its drawing buffer). Null: notes only. */ source(): HTMLCanvasElement | null;
  /** Called just before the picture is taken (e.g. to draw the view once more). */ beforeCopy?(): void;
  /** Pen colours (CSS colours); the first is the start colour. */ colors?: string[];
  /** Pen widths in CSS pixels; the middle one is the start width. */ widths?: number[];
  testId?: string;
  /** The side of the view the tools stand on (default "right"): the pen's own tools open from that edge toward the inside of the view. */ align?: "left" | "right";
  /** Told after every copy: whether the picture reached the clipboard. */ onCopy?(ok: boolean): void;
}
export interface DomSketch { /** The tools (Pen, Copy image; colours, widths, Eraser and Clear while the pen is on). Place it over the view. */ el: HTMLDivElement; strokes(): SketchStroke[]; clear(): void; /** The view with the notes as a PNG. */ picture(): Promise<Blob | null>; /** Show or hide the tools (e.g. from a menu). Hiding also turns the pen off; the lines stay. */ show(visible: boolean): void; dispose(): void }

const COLORS = ["rgb(236, 72, 153)", "rgb(250, 204, 21)", "rgb(56, 189, 248)", "rgb(255, 255, 255)", "rgb(17, 17, 17)"], WIDTHS = [2, 4, 8];

function Tools({ api, o }: { api: { pen: boolean; erase: boolean; color: string; width: number; set(p: Partial<{ pen: boolean; erase: boolean; color: string; width: number }>): void; clear(): void; copy(): Promise<boolean> }; o: DomSketchOptions }) {
  const lang = useLang(), [, tick] = useState(0), [copied, setCopied] = useState<"" | "ok" | "ng">(""), tid = o.testId ?? "sketch", ja = lang === "ja";
  const set = (p: Parameters<typeof api.set>[0]) => { api.set(p); tick((n) => n + 1); };
  const colors = o.colors ?? COLORS, widths = o.widths ?? WIDTHS;
  const cell = { width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", boxSizing: "border-box" as const, padding: 0, flex: "0 0 auto", border: "none", background: "transparent", borderRadius: "var(--nb-radius)", cursor: "pointer", display: "grid", placeItems: "center" };
  const ring = (on: boolean) => ({ outline: on ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none", outlineOffset: "var(--nb-border-w)" });
  return <div style={{ position: "relative", display: "flex", gap: "var(--nb-space-1)", alignItems: "center", padding: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)" }}>
    {/* The pen's own tools open above the two buttons as an overlay, so nothing in the view moves when the pen goes on or off. */}
    {api.pen && <div data-testid={`${tid}-tools`} style={{ position: "absolute", [o.align ?? "right"]: 0, bottom: "100%", marginBottom: "var(--nb-space-1)", display: "flex", alignItems: "center", gap: "var(--nb-space-1)", padding: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap" }}>
      {colors.map((c, n) => <button key={c} type="button" data-testid={`${tid}-color-${n}`} aria-label={`${ja ? "ペンの色" : "Pen colour"} ${n + 1}`} aria-pressed={!api.erase && api.color === c} onClick={() => set({ color: c, erase: false })} style={{ ...cell, ...ring(!api.erase && api.color === c) }}>
        <span aria-hidden style={{ width: "70%", height: "70%", borderRadius: "50%", background: c, border: "var(--nb-border-w) solid var(--nb-line)", boxSizing: "border-box" }} /></button>)}
      <span aria-hidden style={{ width: "var(--nb-border-w)", alignSelf: "stretch", background: "var(--nb-line)" }} />
      {widths.map((w, n) => <button key={w} type="button" data-testid={`${tid}-width-${n}`} aria-label={`${ja ? "線の太さ" : "Line width"} ${w}`} aria-pressed={api.width === w} onClick={() => set({ width: w })} style={{ ...cell, ...ring(api.width === w) }}>
        <span aria-hidden style={{ width: "70%", height: `calc(var(--nb-border-w) * ${w})`, borderRadius: "var(--nb-radius)", background: "var(--nb-fg)" }} /></button>)}
      <ToggleButton testId={`${tid}-eraser`} on={api.erase} title={ja ? "線をなぞると、その線が 1 本消える" : "Drag over a line to remove that line"} onToggle={() => set({ erase: !api.erase })}>{ja ? "消しゴム" : "Eraser"}</ToggleButton>
      <ActionButton testId={`${tid}-clear`} title={ja ? "書いた線を全部消す" : "Remove every line"} onClick={() => { api.clear(); tick((n) => n + 1); }}>{ja ? "全部消す" : "Clear"}</ActionButton>
    </div>}
    <ToggleButton testId={`${tid}-pen`} on={api.pen} title={ja ? "オンの間、左ドラッグで線を書く（中ボタン・ホイールでの視点操作はそのまま）" : "While on, a left drag draws (the middle button and the wheel still turn the view)"} onToggle={() => set({ pen: !api.pen })}>{ja ? "✎ ペン" : "✎ Pen"}</ToggleButton>
    <ActionButton testId={`${tid}-copy`} title={ja ? "このビューだけ（書いた線つき）を画像としてクリップボードに写す" : "Copy this view only (with the pen lines) to the clipboard as a picture"} onClick={() => { void api.copy().then((ok) => { setCopied(ok ? "ok" : "ng"); window.setTimeout(() => setCopied(""), 1600); }); }}>
      {/* Three texts in one cell: the button keeps its width whichever shows. */}
      <span style={{ display: "inline-grid" }}>{[["", ja ? "⧉ 画像をコピー" : "⧉ Copy image"], ["ok", ja ? "✓ コピーした" : "✓ Copied"], ["ng", ja ? "コピーできない" : "Could not copy"]].map(([k, t]) => <span key={k} data-state={k} style={{ gridArea: "1 / 1", visibility: copied === k ? "visible" : "hidden", textAlign: "center" }}>{t}</span>)}</span>
    </ActionButton>
  </div>;
}

export function domSketch(o: DomSketchOptions): DomSketch {
  const host = o.host, layer = document.createElement("canvas"); layer.dataset.testid = `${o.testId ?? "sketch"}-layer`;
  Object.assign(layer.style, { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", pointerEvents: "none" }); host.appendChild(layer);
  let strokes: SketchStroke[] = [], cur: SketchStroke | null = null, erasing = false;
  const st = { pen: false, erase: false, color: (o.colors ?? COLORS)[0], width: (o.widths ?? WIDTHS)[Math.floor((o.widths ?? WIDTHS).length / 2)] };
  const paint = () => { const r = host.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; } const g = layer.getContext("2d"); if (!g) return; g.clearRect(0, 0, w, h); sketchDraw(g, cur ? [...strokes, cur] : strokes, w, h, d); };
  const at = (e: PointerEvent): [number, number] => { const r = host.getBoundingClientRect(); return sketchPoint(e.clientX - r.left, e.clientY - r.top, r.width, r.height); };
  const rub = (e: PointerEvent) => { const r = host.getBoundingClientRect(), n = sketchErase(strokes, at(e), 10 / Math.max(1, r.width), r.height / Math.max(1, r.width)); if (n !== strokes) { strokes = n; paint(); } };
  // Capture on the box: a left press on the view under the notes starts a stroke and does not reach the view; presses on the tools and on other controls pass.
  const down = (e: PointerEvent) => { if (!st.pen || e.button !== 0 || !(e.target instanceof HTMLCanvasElement)) return; e.stopPropagation(); e.preventDefault(); host.setPointerCapture?.(e.pointerId);
    if (st.erase) { erasing = true; rub(e); } else { cur = { color: st.color, width: st.width, points: [at(e)] }; paint(); } };
  const move = (e: PointerEvent) => { if (cur) { e.stopPropagation(); cur = sketchExtend(cur, at(e)); paint(); } else if (erasing) { e.stopPropagation(); rub(e); } };
  const up = (e: PointerEvent) => { if (!cur && !erasing) return; e.stopPropagation(); if (cur) { strokes = [...strokes, cur]; cur = null; } erasing = false; try { host.releasePointerCapture?.(e.pointerId); } catch { /* not captured */ } paint(); };
  host.addEventListener("pointerdown", down, true); host.addEventListener("pointermove", move, true); host.addEventListener("pointerup", up, true); host.addEventListener("pointercancel", up, true);
  const ro = new ResizeObserver(paint); ro.observe(host);
  const picture = async (): Promise<Blob | null> => { o.beforeCopy?.(); const src = o.source(), r = host.getBoundingClientRect(), w = src?.width || Math.max(1, Math.round(r.width)), h = src?.height || Math.max(1, Math.round(r.height));
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); if (!g) return null; if (src) g.drawImage(src, 0, 0, w, h); sketchDraw(g, strokes, w, h, w / Math.max(1, r.width));
    return new Promise((res) => c.toBlob((b) => res(b), "image/png")); };
  const copy = async (): Promise<boolean> => { let ok = false; try { const b = await picture(); if (b && navigator.clipboard && typeof ClipboardItem !== "undefined") { await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); ok = true; } } catch (e) { ok = false; console.warn("Copy image: the picture did not reach the clipboard", e); } o.onCopy?.(ok); return ok; };
  const api = { get pen() { return st.pen; }, get erase() { return st.erase; }, get color() { return st.color; }, get width() { return st.width; },
    set(p: Partial<typeof st>) { Object.assign(st, p); if (!st.pen) { cur = null; erasing = false; } host.style.cursor = st.pen ? "crosshair" : ""; }, clear() { strokes = []; cur = null; paint(); }, copy };
  const el = document.createElement("div"); const root = createRoot(el); root.render(<Tools api={api} o={o} />);
  const draw = () => root.render(<Tools api={api} o={o} />);
  return { el, strokes: () => strokes, clear: api.clear, picture, show(v) { el.hidden = !v; if (!v) { api.set({ pen: false, erase: false }); draw(); } },
    dispose() { ro.disconnect(); host.removeEventListener("pointerdown", down, true); host.removeEventListener("pointermove", move, true); host.removeEventListener("pointerup", up, true); host.removeEventListener("pointercancel", up, true); layer.remove(); queueMicrotask(() => root.unmount()); } };
}
