// One parameter on one row, for panels that draw by hand (plain DOM): a short name on the left, a slider, marks for where the
// value may go, a small tag that says what kind of value it is, a drawn "put it back" arrow that shows while the value was changed by hand, and the number on
// the right. Every part has a fixed place and size: showing or hiding the marks, the tag or the dot, and changing the value,
// never moves the row or anything next to it. Neutral: names, numbers and tones only.
// In a narrow panel the name gives way first (cut with "…", down to two control heights) so the slider keeps at least three control
// heights; the tag, the arrow and the number keep their sizes. The columns depend on the panel width only, never on the value.
import { createRoot } from "react-dom/client";
import { bi, useLang } from "./i18n";
import { ResetIcon } from "./icons";

/** "ok" = drawn in the accent colour, "warn" = drawn in the warning colour (e.g. a value nobody measured). */
export type ParamTone = "ok" | "warn";
/** A span of the slider that is marked under the track (at most two are drawn). */
export interface ParamRange { from: number; to: number; tone?: ParamTone; title?: string }
export interface DomParamRowOptions {
  /** "日本語 / English" or one string. Keep it short: it is cut with "…" at the fixed label width. */
  label: string; value: number; min: number; max: number; step?: number; unit?: string; digits?: number; disabled?: boolean; testId?: string; title?: string;
  ranges?: ParamRange[];
  /** A small tag after the slider (one letter or sign) with a tooltip, e.g. where the value comes from. */
  tag?: { text: string; tone?: ParamTone; title?: string } | null;
  /** True while the value was changed by hand: shows the "put it back" arrow, which is the button that calls `onReset`. */
  edited?: boolean; resetTitle?: string;
  onInput(v: number): void; onCommit?(v: number): void; onReset?(): void;
}

const toneColor = (t?: ParamTone) => (t === "warn" ? "var(--nb-warn)" : "var(--nb-accent)");
const pct = (v: number, o: DomParamRowOptions) => (o.max > o.min ? Math.min(100, Math.max(0, ((v - o.min) / (o.max - o.min)) * 100)) : 0);
function Row({ o }: { o: DomParamRowOptions }) {
  useLang();
  const id = o.testId ?? "param", name = bi(o.label), digits = o.digits ?? 0, cell = "var(--nb-ctl-h)";
  return <div data-testid={id} role="group" aria-label={name} title={o.title ? bi(o.title) : undefined}
    style={{ display: "grid", gridTemplateColumns: `minmax(calc(var(--nb-ctl-h) * 2), var(--nb-label-w, calc(var(--nb-ctl-h) * 6))) minmax(calc(var(--nb-ctl-h) * 3), 1fr) ${cell} ${cell} calc(var(--nb-ctl-h) * 2.2)`, alignItems: "center", columnGap: "var(--nb-space-1)", height: "var(--nb-ctl-h)", minHeight: "var(--nb-ctl-h)", boxSizing: "border-box", padding: "0 var(--nb-space-2)", opacity: o.disabled ? 0.5 : 1 }}>
    <span data-testid={`${id}-label`} style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--nb-font-body)", color: "var(--nb-fg)" }} title={name}>{name}</span>
    <span style={{ position: "relative", minWidth: 0, height: "var(--nb-ctl-h)", display: "grid", alignItems: "center" }}>
      <input data-testid={`${id}-slider`} type="range" aria-label={name} min={o.min} max={o.max} step={o.step ?? 1} value={o.value} disabled={o.disabled}
        onChange={(e) => o.onInput(Number((e.target as HTMLInputElement).value))} onPointerUp={(e) => o.onCommit?.(Number((e.target as HTMLInputElement).value))} onKeyUp={(e) => o.onCommit?.(Number((e.target as HTMLInputElement).value))} style={{ width: "100%", minWidth: 0, margin: 0 }} />
      {(o.ranges ?? []).slice(0, 2).map((r, i) => <span key={i} data-testid={`${id}-range-${i}`} aria-hidden="true" title={r.title ? bi(r.title) : undefined}
        style={{ position: "absolute", left: `${pct(Math.min(r.from, r.to), o)}%`, width: `${Math.abs(pct(r.to, o) - pct(r.from, o))}%`, bottom: `calc(var(--nb-border-w) * ${i * 3})`, height: "calc(var(--nb-border-w) * 2)", background: toneColor(r.tone), borderRadius: "var(--nb-radius-sm)", pointerEvents: "none" }} />)}
    </span>
    <span data-testid={`${id}-tag`} title={o.tag?.title ? bi(o.tag.title) : undefined} style={{ width: cell, textAlign: "center", fontSize: "var(--nb-font-small)", color: toneColor(o.tag?.tone), visibility: o.tag ? "visible" : "hidden", overflow: "hidden", whiteSpace: "nowrap" }}>{o.tag?.text ?? "·"}</span>
    <button data-testid={`${id}-reset`} type="button" aria-label={bi(o.resetTitle ?? "手直しを元に戻す / Undo the hand change")} title={bi(o.resetTitle ?? "手直しを元に戻す / Undo the hand change")} disabled={!o.edited || o.disabled} onClick={() => o.onReset?.()}
      style={{ width: cell, height: cell, padding: 0, border: "none", background: "transparent", color: "var(--nb-accent)", cursor: o.edited ? "pointer" : "default", visibility: o.edited ? "visible" : "hidden", fontSize: "var(--nb-font-body)", lineHeight: 1, display: "grid", placeItems: "center" }}><ResetIcon /></button>
    <span data-testid={`${id}-value`} style={{ textAlign: "right", fontFamily: "var(--nb-mono)", fontSize: "var(--nb-font-small)", color: "var(--nb-muted)", overflow: "hidden", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{o.value.toFixed(digits)}{o.unit ?? ""}</span>
  </div>;
}

export function domParamRow(o: DomParamRowOptions): { el: HTMLDivElement; update(patch: Partial<DomParamRowOptions>): void; dispose(): void } {
  const el = document.createElement("div"); const root = createRoot(el); let cur = o;
  const draw = () => root.render(<Row o={cur} />); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}
