import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";

/**
 * The three kinds of small control, told apart at a glance (Akira, 2026-12-14; rule BTN2 in docs/ui-layout-rules.md):
 *  - ActionButton: raised, does something once when pressed (CSV, Fit …).
 *  - ToggleButton: on / off. Flat when off, filled with the accent colour and a lit dot when on.
 *  - ChoiceButton: one of three or more. Raised, shows the current choice with a ▾ tab; a click (or Enter / ↓) opens the
 *    list and the choice is made there. A click never changes the value by itself, so it cannot be switched by accident.
 * Every control carries data-kind so tests (and users of assistive tech) can tell them apart.
 */

type Common = { testId?: string; title?: string; disabled?: boolean };
const frame = { boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", font: "inherit", cursor: "pointer", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", color: "var(--nb-fg)", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" } as const;
const raised = { background: "color-mix(in srgb, var(--nb-fg) 10%, var(--nb-panel))", boxShadow: "0 var(--nb-border-w) 0 var(--nb-line)" } as const;

/** Reserves the width of the widest of `all` so a label that changes (Pause / Run) never moves its neighbours. */
export function Fixed({ all, children }: { all: React.ReactNode[]; children: React.ReactNode }) {
  return <span style={{ display: "inline-grid", justifyItems: "center" }}>
    {all.map((x, i) => <span key={i} aria-hidden="true" style={{ gridArea: "1 / 1", visibility: "hidden", whiteSpace: "nowrap" }}>{x}</span>)}
    <span style={{ gridArea: "1 / 1", whiteSpace: "nowrap" }}>{children}</span>
  </span>;
}

export function ActionButton({ children, onClick, testId, title, disabled }: Common & { children: React.ReactNode; onClick(): void }) {
  return <button data-testid={testId} data-kind="action" title={title} disabled={disabled} onClick={onClick} style={{ ...frame, ...raised, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>{children}</button>;
}

export function ToggleButton({ on, onToggle, children, testId, title, disabled }: Common & { on: boolean; onToggle(): void; children: React.ReactNode }) {
  return <button data-testid={testId} data-kind="toggle" aria-pressed={on} title={title} disabled={disabled} onClick={onToggle}
    style={{ ...frame, background: on ? "var(--nb-accent)" : "transparent", color: on ? "var(--nb-on-accent)" : "var(--nb-fg)", borderColor: on ? "var(--nb-accent)" : "var(--nb-line)", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1 }}>
    <span aria-hidden="true" style={{ width: "var(--nb-space-2)", height: "var(--nb-space-2)", borderRadius: "50%", boxSizing: "border-box", border: "var(--nb-border-w) solid currentColor", background: on ? "currentColor" : "transparent", flex: "0 0 auto" }} />{children}
  </button>;
}

export interface ChoiceOption<T extends string | number> { value: T; label: string }

export function ChoiceButton<T extends string | number>({ value, options, onChange, testId, title, disabled, leading }: Common & { value: T; options: ChoiceOption<T>[]; onChange(v: T): void; leading?: React.ReactNode }) {
  const [open, setOpenRaw] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // The list is drawn with position: fixed from the button's rectangle, so it never enlarges a scrolling panel (nothing scrolls or moves when it opens),
  // and it opens upward when there is no room below (rule STAB1: a pop-up is overlaid, never pushes or scrolls the UI).
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; minWidth: number } | null>(null);
  const place = () => { if (!box.current) return; const r = box.current.getBoundingClientRect(); const need = options.length * 30 + 16; const up = window.innerHeight - r.bottom < need && r.top > window.innerHeight - r.bottom; setPos({ left: r.left, minWidth: r.width, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) }); };
  const setOpen = (v: boolean) => { if (v) place(); setOpenRaw(v); };
  const cur = options.find((o) => o.value === value) ?? options[0];
  useEffect(() => { if (!open) return; const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; const scrolled = () => place(); window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key); window.addEventListener("scroll", scrolled, true); window.addEventListener("resize", scrolled); return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); window.removeEventListener("scroll", scrolled, true); window.removeEventListener("resize", scrolled); }; }, [open]);
  return <span ref={box} style={{ position: "relative", display: "inline-flex" }}>
    <button data-testid={testId} data-kind="choice" data-value={String(value)} aria-haspopup="listbox" aria-expanded={open} disabled={disabled}
      title={`${title ?? ""}${title ? " — " : ""}${tr("クリックで一覧を開いて選ぶ", "click to open the list and pick")}`}
      onClick={() => setOpen(!open)}
      onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); } }}
      style={{ ...frame, ...raised, paddingRight: 0, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>
      {leading}<span style={{ display: "inline-grid" }}>{options.map((o) => <span key={String(o.value)} aria-hidden={o === cur ? undefined : true} style={{ gridArea: "1 / 1", visibility: o === cur ? "visible" : "hidden", whiteSpace: "nowrap" }}>{o.label}</span>)}</span>
      <span aria-hidden="true" style={{ alignSelf: "stretch", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-1)", marginLeft: "var(--nb-space-1)", borderLeft: "var(--nb-border-w) solid var(--nb-line)" }}>▾</span>
    </button>
    {open && pos && <div role="listbox" data-testid={testId ? `${testId}-list` : undefined} style={{ position: "fixed", left: pos.left, ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }), zIndex: 70, minWidth: pos.minWidth, padding: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)" }}>
      {options.map((o) => <button key={String(o.value)} role="option" aria-selected={o.value === value} data-testid={testId ? `${testId}-opt-${o.value}` : undefined} onClick={() => { setOpen(false); if (o.value !== value) onChange(o.value); }}
        style={{ display: "flex", width: "100%", gap: "var(--nb-space-2)", padding: "var(--nb-space-1) var(--nb-space-3)", font: "inherit", textAlign: "left", cursor: "pointer", border: 0, borderRadius: "var(--nb-radius-sm)", whiteSpace: "nowrap", background: o.value === value ? "var(--nb-accent)" : "transparent", color: o.value === value ? "var(--nb-on-accent)" : "var(--nb-fg)" }}><span style={{ width: "1ch" }}>{o.value === value ? "✓" : ""}</span>{o.label}</button>)}
    </div>}
  </span>;
}

/**
 * StatusButton: the calm state buttons of a Header or a panel toolbar (Blender / Premiere style): a dark face with a thin frame,
 * and colour only where a state is on. Same height, radius and weight as the other buttons; the size never changes with the state.
 *  - "default": an ordinary button (frameless like the others).
 *  - "toggle":  ON / OFF. ON = a faint accent tint, an accent frame and a filled dot; OFF = a hollow dot. Told apart by the dot, not by colour alone. aria-pressed.
 *  - "danger":  a dangerous action (Stop all, E-STOP): thin red frame and red text; `on` (held / latched) = a red face.
 *  - "status":  shows a state, no click: like toggle with the dot, never pressable.
 * `labels` lists every text the button can show so its width is reserved (no jump when the label changes).
 */
export type StatusVariant = "default" | "toggle" | "danger" | "status";
export function StatusButton({ variant = "default", on = false, onClick, children, labels, testId, title, disabled }: Common & { variant?: StatusVariant; on?: boolean; onClick?(): void; children: React.ReactNode; labels?: React.ReactNode[] }) {
  const dot = variant === "toggle" || variant === "status";
  const danger = variant === "danger";
  const tint = "color-mix(in srgb, var(--nb-accent) 16%, var(--nb-panel))";
  const style: React.CSSProperties = {
    boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)", whiteSpace: "nowrap",
    font: "inherit", fontWeight: 500, borderRadius: "var(--nb-radius-sm)", cursor: disabled || variant === "status" ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
    border: `var(--nb-border-w) solid ${danger ? "var(--nb-warn)" : dot && on ? "var(--nb-accent)" : "var(--nb-line)"}`,
    color: danger ? (on ? "var(--nb-on-warn)" : "var(--nb-warn)") : "var(--nb-fg)",
    background: danger ? (on ? "var(--nb-warn)" : "transparent") : dot && on ? tint : "transparent",
  };
  const label = labels && labels.length ? <Fixed all={labels}>{children}</Fixed> : children;
  return <button type="button" data-testid={testId} data-kind={variant === "default" ? "action" : variant} data-variant={variant} data-on={on ? "1" : "0"} {...(variant === "toggle" ? { "aria-pressed": on } : {})} {...(danger ? { "data-danger": "1" } : {})} title={title} disabled={disabled || variant === "status"} onClick={variant === "status" ? undefined : onClick} style={style}>
    {dot && <span aria-hidden="true" data-dot={on ? "on" : "off"} style={{ flex: "none", boxSizing: "border-box", width: "var(--nb-space-2)", height: "var(--nb-space-2)", borderRadius: "50%", border: "var(--nb-border-w) solid currentColor", background: on ? "var(--nb-accent)" : "transparent", borderColor: on ? "var(--nb-accent)" : "var(--nb-muted)" }} />}
    {label}
  </button>;
}
