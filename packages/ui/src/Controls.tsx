import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";

/**
 * The three kinds of small control, told apart at a glance (Akira, 2026-12-14; rule BTN2 in docs/ui-layout-rules.md):
 *  - ActionButton: raised, does something once when pressed (CSV, Fit …).
 *  - ToggleButton: on / off. Flat when off, filled with the accent colour and a lit dot when on.
 *  - ChoiceButton: one of three or more. Raised, shows the current choice with a ▾ tab; a click steps to the next choice,
 *    holding the pointer (or Alt+↓) opens the list to pick directly.
 * Every control carries data-kind so tests (and users of assistive tech) can tell them apart.
 */

type Common = { testId?: string; title?: string; disabled?: boolean };
const frame = { minHeight: "var(--nb-space-5)", padding: "0 var(--nb-space-2)", font: "inherit", cursor: "pointer", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", color: "var(--nb-fg)", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" } as const;
const raised = { background: "color-mix(in srgb, var(--nb-fg) 10%, var(--nb-panel))", boxShadow: "0 var(--nb-border-w) 0 var(--nb-line)" } as const;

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
const HOLD_MS = 450;

export function ChoiceButton<T extends string | number>({ value, options, onChange, testId, title, disabled, leading }: Common & { value: T; options: ChoiceOption<T>[]; onChange(v: T): void; leading?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null); const held = useRef(false); const box = useRef<HTMLSpanElement>(null);
  const idx = Math.max(0, options.findIndex((o) => o.value === value)); const cur = options[idx];
  const step = (d: number) => { if (options.length) onChange(options[(idx + d + options.length) % options.length].value); };
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => { if (!open) return; const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key); return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); }; }, [open]);
  useEffect(() => clear, []);
  return <span ref={box} style={{ position: "relative", display: "inline-flex" }}>
    <button data-testid={testId} data-kind="choice" data-value={String(value)} aria-haspopup="listbox" aria-expanded={open} disabled={disabled}
      title={`${title ?? ""}${title ? " — " : ""}${tr("クリックで次へ、長押しで一覧", "click = next, hold = list")}`}
      onPointerDown={(e) => { if (e.button !== 0 || disabled) return; held.current = false; clear(); timer.current = setTimeout(() => { held.current = true; setOpen(true); }, HOLD_MS); }}
      onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear}
      onClick={() => { if (held.current) { held.current = false; return; } if (open) { setOpen(false); return; } step(1); }}
      onKeyDown={(e) => { if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); setOpen(true); } else if (e.key === "ArrowDown") { e.preventDefault(); step(1); } else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); } }}
      style={{ ...frame, ...raised, paddingRight: 0, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>
      {leading}<span>{cur?.label}</span>
      <span aria-hidden="true" style={{ alignSelf: "stretch", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-1)", marginLeft: "var(--nb-space-1)", borderLeft: "var(--nb-border-w) solid var(--nb-line)", color: "var(--nb-muted)" }}>▾</span>
    </button>
    {open && <div role="listbox" data-testid={testId ? `${testId}-list` : undefined} style={{ position: "absolute", top: "100%", left: 0, zIndex: 70, minWidth: "100%", marginTop: "var(--nb-space-1)", padding: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)" }}>
      {options.map((o) => <button key={String(o.value)} role="option" aria-selected={o.value === value} data-testid={testId ? `${testId}-opt-${o.value}` : undefined} onClick={() => { setOpen(false); if (o.value !== value) onChange(o.value); }}
        style={{ display: "flex", width: "100%", gap: "var(--nb-space-2)", padding: "var(--nb-space-1) var(--nb-space-3)", font: "inherit", textAlign: "left", cursor: "pointer", border: 0, borderRadius: "var(--nb-radius-sm)", whiteSpace: "nowrap", background: o.value === value ? "var(--nb-accent)" : "transparent", color: o.value === value ? "var(--nb-on-accent)" : "var(--nb-fg)" }}><span style={{ width: "1ch" }}>{o.value === value ? "✓" : ""}</span>{o.label}</button>)}
    </div>}
  </span>;
}
