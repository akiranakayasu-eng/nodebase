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

/** The one main action of a screen (Export, Detect): accent-filled, taller than the others, so it cannot be missed. Same rules as ActionButton (STAB1: no layout shift; give `labels` if the text changes). */
export function PrimaryButton({ children, onClick, testId, title, disabled, labels }: Common & { children: React.ReactNode; onClick(): void; labels?: React.ReactNode[] }) {
  const label = labels && labels.length ? <Fixed all={labels}>{children}</Fixed> : children;
  return <button type="button" data-testid={testId} data-kind="primary" data-primary="1" title={title} disabled={disabled} onClick={onClick} style={{ boxSizing: "border-box", minHeight: "calc(var(--nb-ctl-h) * 1.5)", padding: "0 var(--nb-space-3)", display: "inline-flex", alignItems: "center", justifyContent: "center", maxWidth: "100%", textAlign: "center", font: "inherit", fontWeight: 700, borderRadius: "var(--nb-radius-sm)", border: "var(--nb-border-w) solid var(--nb-accent)", background: "var(--nb-accent)", color: "var(--nb-on-accent)", opacity: disabled ? 0.4 : 1, cursor: disabled ? "default" : "pointer" }}>{label}</button>;
}

export function ToggleButton({ on, onToggle, children, testId, title, disabled }: Common & { on: boolean; onToggle(): void; children: React.ReactNode }) {
  return <StatusButton variant="toggle" on={on} onClick={onToggle} testId={testId} title={title} disabled={disabled}>{children}</StatusButton>;
}

export interface ChoiceOption<T extends string | number> { value: T; label: string }

export function ChoiceButton<T extends string | number>({ value, options, onChange, testId, title, disabled, leading, width }: Common & { value: T; options: ChoiceOption<T>[]; onChange(v: T): void; leading?: React.ReactNode; /** A fixed CSS width for the button (e.g. "11em"). Use it when the options change (a list of items), so the button never grows or shrinks; the label is cut. */ width?: string }) {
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
      style={{ ...frame, justifyContent: "space-between", textAlign: "left", background: "transparent", fontWeight: 500, paddingRight: "var(--nb-space-1)", opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer", ...(width ? { width, minWidth: width, maxWidth: width, boxSizing: "border-box", overflow: "hidden", justifyContent: "space-between" } : {}) }}>
      {leading}<span style={{ display: "inline-grid", ...(width ? { minWidth: 0, gridTemplateColumns: "minmax(0, 1fr)" } : {}) }}>{options.map((o) => <span key={String(o.value)} aria-hidden={o === cur ? undefined : true} style={{ gridArea: "1 / 1", visibility: o === cur ? "visible" : "hidden", whiteSpace: "nowrap", ...(width ? { overflow: "hidden", textOverflow: "ellipsis" } : {}) }}>{o.label}</span>)}</span>
      <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", marginLeft: "var(--nb-space-1)", color: "var(--nb-muted)" }}>▾</span>
    </button>
    {open && pos && <div role="listbox" data-testid={testId ? `${testId}-list` : undefined} style={{ position: "fixed", left: pos.left, ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }), zIndex: 70, minWidth: pos.minWidth, padding: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)" }}>
      {options.map((o) => <button key={String(o.value)} role="option" aria-selected={o.value === value} data-testid={testId ? `${testId}-opt-${o.value}` : undefined} onClick={() => { setOpen(false); if (o.value !== value) onChange(o.value); }}
        style={{ display: "flex", width: "100%", gap: "var(--nb-space-2)", padding: "var(--nb-space-1) var(--nb-space-3)", font: "inherit", textAlign: "left", cursor: "pointer", border: 0, borderRadius: "var(--nb-radius-sm)", whiteSpace: "nowrap", background: o.value === value ? "var(--nb-accent)" : "transparent", color: o.value === value ? "var(--nb-on-accent)" : "var(--nb-fg)" }}>{o.label}{o.value === value && <span aria-hidden="true" style={{ marginInlineStart: "auto", paddingInlineStart: "var(--nb-space-2)" }}>✓</span>}</button>)}
    </div>}
  </span>;
}


/**
 * IconButton: a button that shows only an icon (Akira 12/19: keep a function as an icon only, or in a right-click menu, instead of a labelled button).
 * `label` is required: it is the tooltip and the accessible name. 24 px hit target, fixed square, never resizes. `pressed` makes it a toggle (aria-pressed, accent tint).
 */
/** Icons are monochrome (Akira 12/28: greys only, no hue): a colour emoji icon keeps its shading but loses its colour. Size and position do not change. */
export const MONO_ICON: React.CSSProperties = { filter: "grayscale(1)", fontVariantEmoji: "text" as never };
export function IconButton({ icon, label, onClick, pressed, testId, disabled }: { icon: React.ReactNode; label: string; onClick(e: React.MouseEvent<HTMLButtonElement>): void; pressed?: boolean; testId?: string; disabled?: boolean }) {
  return <button type="button" data-testid={testId} data-kind="icon" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={(e) => onClick(e)}
    style={{ boxSizing: "border-box", width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", minWidth: "var(--nb-ctl-h)", padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", font: "inherit", lineHeight: 1,
      border: pressed ? "var(--nb-border-w) solid var(--nb-accent)" : "var(--nb-border-w) solid transparent", borderRadius: "var(--nb-radius-sm)", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1, color: pressed ? "var(--nb-accent)" : "var(--nb-fg)",
      background: pressed ? "color-mix(in srgb, var(--nb-accent) 16%, var(--nb-panel))" : "transparent" }}>{typeof icon === "string" ? <span style={MONO_ICON}>{icon}</span> : icon}</button>;
}

/**
 * Section: a closable group (Akira 12/19: the old framed "▾ Reactions" button looked nested INSIDE its own content, because the content was not indented).
 * The head is frameless, at the left edge, with a caret (▾ open / ▸ closed) in a fixed 1ch cell and a bold title; the body is indented under a thin guide line,
 * so the hierarchy reads head → body at a glance. The head never changes size when it opens or closes; only the body shows or hides (a user-requested change).
 */
export function SectionHead({ title, open, onToggle, count, testId }: { title: React.ReactNode; open: boolean; onToggle(): void; count?: React.ReactNode; testId?: string }) {
  return <button type="button" data-testid={testId} data-kind="section" aria-expanded={open} onClick={onToggle}
    title={open ? tr("クリックで閉じる", "Click to close") : tr("クリックで開く", "Click to open")}
    style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", width: "100%", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", font: "inherit", fontWeight: 600, textAlign: "left", color: "var(--nb-fg)", background: "transparent", border: 0, borderRadius: "var(--nb-radius-sm)", cursor: "pointer", boxSizing: "border-box" }}>
    <span aria-hidden="true" style={{ display: "inline-block", width: "1ch", color: "var(--nb-muted)" }}>{open ? "▾" : "▸"}</span>
    <span>{title}</span>
    {count !== undefined && <span style={{ marginLeft: "auto", fontWeight: 400, color: "var(--nb-muted)" }}>{count}</span>}
  </button>;
}
export function sectionBodyStyle(): React.CSSProperties { return { marginLeft: "calc(var(--nb-space-2) + 0.5ch)", paddingLeft: "calc(0.5ch + var(--nb-space-2))", borderLeft: "var(--nb-border-w) solid var(--nb-line)" }; }
export function Section({ title, open, defaultOpen = true, onToggle, count, testId, children }: { title: React.ReactNode; open?: boolean; defaultOpen?: boolean; onToggle?(open: boolean): void; count?: React.ReactNode; testId?: string; children: React.ReactNode }) {
  const [own, setOwn] = useState(defaultOpen); const isOpen = open ?? own;
  const toggle = () => { const n = !isOpen; if (open === undefined) setOwn(n); onToggle?.(n); };
  return <div data-testid={testId ? `${testId}-section` : undefined}>
    <SectionHead title={title} open={isOpen} onToggle={toggle} count={count} testId={testId} />
    {isOpen && <div style={sectionBodyStyle()}>{children}</div>}
  </div>;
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

/**
 * FieldRow: "label on the left, the control on the right, one row" (rule of 2026-12-14). The label column has a fixed width (`labelWidth`, in em),
 * so a list of rows lines up and nothing moves when a value or a message changes. `hint` is drawn in the same row, to the right, in a reserved width (`hintWidth`, em; longer text is cut with an ellipsis).
 */
export function FieldRow({ label, children, hint, labelWidth = 9, hintWidth = 6, testId }: { label: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode; labelWidth?: number; hintWidth?: number; testId?: string }) {
  return <div data-testid={testId} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
    <span style={{ flex: `0 0 ${labelWidth}em`, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)" }}>{label}</span>
    <span style={{ flex: "1 1 auto", minWidth: 0, display: "inline-flex", alignItems: "center", gap: "var(--nb-space-2)" }}>{children}</span>
    {hint !== undefined && <span style={{ flex: `0 0 ${hintWidth}em`, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>{hint}</span>}
  </div>;
}

/**
 * TextField: a one-line text input in the base look (dark face, thin frame; a red frame when `invalid`). `mono` uses a monospaced, tabular font (IP addresses, ports, numbers),
 * and `width` (em) fixes the width so a value never changes it. The value is committed on Enter or when focus leaves (`onCommit`), never while typing, unless `live` is set.
 */
export function TextField({ value, onCommit, live, mono, width, invalid, placeholder, testId, title, disabled, ariaLabel, secret }: Common & { value: string; onCommit(v: string): void; live?: boolean; mono?: boolean; width?: number; invalid?: boolean; placeholder?: string; ariaLabel?: string; secret?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const commit = () => { if (draft !== null && draft !== value) onCommit(draft); setDraft(null); };
  return <input type={secret ? "password" : "text"} autoComplete={secret ? "off" : undefined} data-testid={testId} data-kind="text" data-invalid={invalid ? "1" : "0"} aria-invalid={invalid || undefined} aria-label={ariaLabel} title={title} disabled={disabled} placeholder={placeholder} value={shown}
    onChange={(e) => { setDraft(e.target.value); if (live) onCommit(e.target.value); }} onBlur={commit}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key === "Escape") setDraft(null); }}
    style={{ boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", width: width ? `${width}em` : "100%", minWidth: 0, padding: "0 var(--nb-space-2)", font: "inherit", ...(mono ? { fontFamily: "var(--nb-mono, ui-monospace, SFMono-Regular, Menlo, monospace)" } : {}), fontVariantNumeric: "tabular-nums", color: "var(--nb-fg)", background: "var(--nb-panel)", border: `var(--nb-border-w) solid ${invalid ? "var(--nb-warn)" : "var(--nb-line)"}`, borderRadius: "var(--nb-radius-sm)", opacity: disabled ? 0.5 : 1 }} />;
}

/** MonoValue: a number or short text that changes often (counts, rates, times): monospaced, tabular and a fixed width of `chars` characters, so it never moves its neighbours. */
export function MonoValue({ children, chars, testId, align = "right" }: { children: React.ReactNode; chars: number; testId?: string; align?: "left" | "right" }) {
  return <span data-testid={testId} style={{ display: "inline-block", boxSizing: "content-box", width: `${chars}ch`, textAlign: align, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontVariantNumeric: "tabular-nums", fontFamily: "var(--nb-mono, ui-monospace, SFMono-Regular, Menlo, monospace)" }}>{children}</span>;
}
