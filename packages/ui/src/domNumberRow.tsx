// One number on one row for panels that draw by hand (plain DOM), built like the Inspector's rows: a short name on the left, the base's number box
// (drag, click to type, Shift x10 / Alt x0.1, right-click menu, default value and the ↺ button) and the unit, then a small mark at the right end
// (tone "ok" / "warn" and a tooltip: e.g. a value nobody measured). Neutral: names, numbers and tones only.
// Every part has a fixed place and size: changing the value, the unit, the mark or the default never moves the row or anything next to it,
// and the columns depend on the panel width only (rule STAB1). The name gives way first (cut with "…").
import { createRoot } from "react-dom/client";
import { bi, useLang } from "./i18n";
import { NumberBox } from "./NumberBox";
import type { ParamTone } from "./domParamRow";

export interface DomNumberRowOptions {
  /** "日本語 / English" or one string. Keep it short: it is cut with "…" at the fixed label width. */
  label: string; value: number; unit?: string; digits?: number; min?: number; max?: number; step?: number; disabled?: boolean; testId?: string; title?: string;
  /** The default value: the number box then shows its ↺ button (enabled only while the value differs) and right-click / double-click / Ctrl-click reset. */
  defaultValue?: number;
  /** A small mark at the right end (one letter or sign) with a tooltip, e.g. where the value comes from. Its place is always kept. */
  tag?: { text: string; tone?: ParamTone; title?: string } | null;
  onCommit(v: number): void;
  /** A reset that does more than set the default (e.g. clear an override). Takes the place of the one made from `defaultValue`. */
  onReset?(): void;
  /** Tell the box it is already at its default when `defaultValue` is not known to it (used with `onReset`). */
  isDefault?: boolean;
}

const toneColor = (t?: ParamTone) => (t === "warn" ? "var(--nb-warn)" : "var(--nb-accent)");
function Row({ o }: { o: DomNumberRowOptions }) {
  useLang();
  const id = o.testId ?? "numrow", name = bi(o.label), cell = "var(--nb-ctl-h)";
  return <div data-testid={id} role="group" aria-label={name} title={o.title ? bi(o.title) : undefined}
    style={{ display: "grid", gridTemplateColumns: `minmax(calc(var(--nb-ctl-h) * 2), var(--nb-label-w, calc(var(--nb-ctl-h) * 6))) minmax(calc(var(--nb-ctl-h) * 3), 1fr) calc(var(--nb-ctl-h) * 1.6) ${cell}`, alignItems: "center", columnGap: "var(--nb-space-2)", height: cell, minWidth: 0, boxSizing: "border-box" }}>
    <span data-testid={`${id}-label`} style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--nb-font-body)", color: "var(--nb-fg)" }} title={name}>{name}</span>
    <NumberBox testId={`${id}-box`} name={name} value={o.value} onCommit={o.onCommit} min={o.min} max={o.max} step={o.step} digits={o.digits} disabled={o.disabled}
      defaultValue={o.defaultValue} onReset={o.onReset} isDefault={o.isDefault} />
    <span data-testid={`${id}-unit`} style={{ minWidth: 0, height: cell, lineHeight: cell, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--nb-font-small)", color: "var(--nb-muted)" }}>{o.unit ?? ""}</span>
    <span data-testid={`${id}-tag`} title={o.tag?.title ? bi(o.tag.title) : undefined} style={{ width: cell, height: cell, lineHeight: cell, textAlign: "center", fontSize: "var(--nb-font-small)", color: toneColor(o.tag?.tone), visibility: o.tag ? "visible" : "hidden", overflow: "hidden", whiteSpace: "nowrap", cursor: o.tag?.title ? "help" : "default" }}>{o.tag?.text ?? ""}</span>
  </div>;
}

export function domNumberRow(o: DomNumberRowOptions): { el: HTMLDivElement; update(patch: Partial<DomNumberRowOptions>): void; dispose(): void } {
  const el = document.createElement("div"); const root = createRoot(el); let cur = o;
  const draw = () => root.render(<Row o={cur} />); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}
