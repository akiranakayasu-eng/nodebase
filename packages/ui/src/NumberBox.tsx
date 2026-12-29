import { useRef, useState } from "react";
import { ResetIcon } from "./icons";
import { ContextMenu, type ContextItem } from "./ContextMenu";
import { tr } from "./i18n";

const stepOf = (v: number) => (Number.isInteger(v) ? 1 : 0.01);
const clean = (v: number) => Number(v.toFixed(6));

/** A parameter with both min and max shows its value as a bar (Blender style): the filled part is the share of the range. */
function NumberCore({ value, onCommit, mixed, min, max, onReset, name, step, digits, disabled }: { name?: string; value: number; onCommit(v: number): void; mixed?: boolean; min?: number; max?: number; onReset?(): void; step?: number; digits?: number; disabled?: boolean }) {
  const ranged = typeof min === "number" && typeof max === "number" && max > min;
  const lim = (v: number) => (ranged ? Math.min(max!, Math.max(min!, v)) : v);
  const pct = ranged && !mixed ? Math.round(((lim(value) - min!) / (max! - min!)) * 100) : 0;
  const commitTo = onCommit; onCommit = (v: number) => commitTo(lim(v));
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const items: ContextItem[] = [
    { id: "reset", label: tr("既定値に戻す", "Reset to default"), disabled: !onReset, run: () => { onReset?.(); setMenu(null); } },
    { id: "copy", label: tr("値をコピー", "Copy value"), run: () => { void navigator.clipboard?.writeText(String(value)).catch(() => undefined); setMenu(null); } },
    { id: "paste", label: tr("値を貼り付け", "Paste value"), run: () => { setMenu(null); void navigator.clipboard?.readText().then((t) => { const v = Number(t.trim()); if (t.trim() !== "" && Number.isFinite(v)) onCommit(v); }).catch(() => undefined); } },
  ];
  const withMenu = (el: React.ReactElement) => <>{el}{menu && <ContextMenu title={name} items={items} screen={menu} onClose={() => setMenu(null)} />}</>;
  if (!editing) return withMenu(
    <button data-testid="number-field" disabled={disabled} title={tr("クリックで入力、左右にドラッグで変更 (Shift = 10 倍, Alt = 0.1 倍)", "Click to type, drag left/right to change (Shift = x10, Alt = x0.1)")}
      onClick={(e) => { if (e.detail === 0) { setText(mixed ? "" : String(value)); setEditing(true); } /* keyboard (Enter / Space) or Tab from the previous field */ }}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
      onPointerDown={(e) => { if (e.button !== 0) return; if ((e.ctrlKey || e.metaKey) && onReset) { e.preventDefault(); onReset(); return; } drag.current = { x: e.clientX, v: value, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (!d.moved && Math.abs(dx) < 3) return; d.moved = true;
        const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; onCommit(clean(d.v + Math.round(dx / 2) * (step ?? stepOf(d.v)) * k)); }}
      onDoubleClick={() => onReset?.()}
      onPointerUp={(e) => { const d = drag.current; drag.current = null; (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); if (d && !d.moved) { setText(mixed ? "" : String(value)); setEditing(true); } }}
      style={{ color: "var(--nb-accent)", opacity: disabled ? 0.5 : 1, background: ranged ? `linear-gradient(to right, var(--nb-line) ${pct}%, transparent ${pct}%)` : "none", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", padding: "0 var(--nb-space-2)", height: "var(--nb-ctl-h)", width: "100%", boxSizing: "border-box", textAlign: "center", cursor: "ew-resize", font: "inherit", touchAction: "none", ...(menu ? { outline: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", outlineOffset: "var(--nb-border-w)" } : {}) }} data-menu-open={menu ? "1" : undefined}>{mixed ? "—" : digits !== undefined ? value.toFixed(digits) : value}</button>
  );
  const commit = () => { const v = Number(text); if (text.trim() !== "" && Number.isFinite(v)) onCommit(v); setEditing(false); };
  const bump = (dir: number, e: React.KeyboardEvent) => { const cur = Number(text); const base = Number.isFinite(cur) && text.trim() !== "" ? cur : value; const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; const nv = clean(base + dir * (step ?? stepOf(base)) * k); setText(String(nv)); onCommit(nv); };
  return withMenu(<input autoFocus data-nf="1" onDoubleClick={() => { if (onReset) { onReset(); setEditing(false); } }} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Tab") { const all = [...document.querySelectorAll<HTMLElement>("[data-testid=number-field], input[data-nf]")]; const i = all.indexOf(e.currentTarget), t = all[i + (e.shiftKey ? -1 : 1)]; if (t && t.tagName === "BUTTON") { e.preventDefault(); commit(); window.setTimeout(() => t.click(), 0); } else commit(); } else if (e.key === "Enter") commit(); else if (e.key === "Escape") setEditing(false); else if (e.key === "ArrowUp") { e.preventDefault(); bump(1, e); } else if (e.key === "ArrowDown") { e.preventDefault(); bump(-1, e); } }} style={{ width: "100%", boxSizing: "border-box", textAlign: "center", ...(menu ? { outline: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", outlineOffset: "var(--nb-border-w)" } : {}) }} />);
}

export interface NumberBoxProps {
  value: number; onCommit(v: number): void;
  /** The default value. With it, the box shows a reset button (enabled only while the value differs) and the right-click / double-click / Ctrl-click reset work without more code. */
  defaultValue?: number;
  /** A reset that does more than set the default (e.g. clear an override). Takes the place of the one made from `defaultValue`. */
  onReset?(): void;
  /** Tell the box it is already at its default when `defaultValue` is not known to it (used with `onReset`). */
  isDefault?: boolean;
  min?: number; max?: number; mixed?: boolean; name?: string;
  /** The amount one step of the drag (2 px) or one arrow key changes the value by. Default: 1 for a whole number, otherwise 0.01. */
  step?: number;
  /** Show the value with this many decimals (the value itself is not rounded). */
  digits?: number;
  /** Not editable: no drag, no typing, no reset. */
  disabled?: boolean;
  /** Draw the reset button next to the box (default true). Turn off where the row already has its own reset button. */
  resetButton?: boolean;
  testId?: string;
}
/**
 * The number box of the base: drag left / right to change (Shift x10, Alt x0.1), click to type, arrows to step, right-click menu, double-click or Ctrl-click to reset,
 * and a reset button (↺) beside it. The button is always there at a fixed size (the hit target of the control height); only its enabled state changes,
 * so nothing around it ever moves. Pass `defaultValue` and it works.
 */
export function NumberBox({ defaultValue, onReset, isDefault, resetButton = true, testId, ...p }: NumberBoxProps) {
  const reset = onReset ?? (defaultValue !== undefined ? () => p.onCommit(defaultValue) : undefined);
  const atDefault = isDefault ?? (defaultValue !== undefined && !p.mixed && Math.abs(p.value - defaultValue) < 1e-9);
  if (!resetButton) return <NumberCore {...p} onReset={reset} />;
  const off = !reset || atDefault || !!p.disabled;
  return <div data-testid={testId ?? "number-box"} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) var(--nb-ctl-h)", columnGap: "var(--nb-space-1)", alignItems: "center", width: "100%", minWidth: 0 }}>
    <NumberCore {...p} onReset={reset} />
    <button type="button" data-testid="number-reset" disabled={off} aria-label={tr("既定値に戻す", "Reset to default")} title={off ? tr("既定値と同じ", "Already the default") : tr(`既定値に戻す (${defaultValue ?? ""})`, `Reset to default (${defaultValue ?? ""})`)}
      onClick={() => reset?.()} style={{ background: "none", border: "none", cursor: off ? "default" : "pointer", padding: 0, width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--nb-muted)", opacity: off ? 0.35 : 1 }}><ResetIcon /></button>
  </div>;
}
