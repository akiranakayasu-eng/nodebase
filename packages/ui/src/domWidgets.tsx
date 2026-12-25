import { createRoot } from "react-dom/client";
import { ResetIcon } from "./icons";
import { ActionButton, ToggleButton, SectionHead, sectionBodyStyle } from "./Controls";

/**
 * Base buttons for panels that draw by hand (plain DOM, no React). The same ActionButton / ToggleButton the rest of the app uses, so look, 24 px hit target and
 * position-invariance rules hold; the panel just gets an element to append and an `update` to change it.
 */
export interface DomButtonOptions { /** A drawn sign before the label ("reset" = the put-it-back arrow). */ icon?: "reset"; label: string; title?: string; testId?: string; disabled?: boolean; onClick(): void }
export interface DomToggleOptions { label: string; title?: string; testId?: string; disabled?: boolean; on: boolean; onToggle(): void }
export interface DomWidget<T> { el: HTMLSpanElement; update(patch: Partial<T>): void; dispose(): void }

function mount<T>(initial: T, view: (o: T) => React.ReactNode): DomWidget<T> {
  const el = document.createElement("span"); el.style.display = "inline-flex";
  const root = createRoot(el); let cur = initial;
  const draw = () => root.render(view(cur)); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}

export function domActionButton(o: DomButtonOptions): DomWidget<DomButtonOptions> {
  return mount(o, (c) => <ActionButton onClick={c.onClick} testId={c.testId} title={c.title} disabled={c.disabled}>{c.icon === "reset" ? <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" }}><ResetIcon />{c.label}</span> : c.label}</ActionButton>);
}
export function domToggleButton(o: DomToggleOptions): DomWidget<DomToggleOptions> {
  return mount(o, (c) => <ToggleButton on={c.on} onToggle={c.onToggle} testId={c.testId} title={c.title} disabled={c.disabled}>{c.label}</ToggleButton>);
}

export interface DomSectionOptions { title: string; open: boolean; count?: string; testId?: string; onToggle?(open: boolean): void }
/**
 * A closable section for hand-drawn panels: `el` holds the head and `body`; append the section's own elements to `body`.
 * The same look as the React Section (frameless head, caret in a fixed cell, indented body under a guide line). Closing hides the body only.
 */
export function domSection(o: DomSectionOptions): { el: HTMLDivElement; body: HTMLDivElement; update(patch: Partial<DomSectionOptions>): void; dispose(): void } {
  const el = document.createElement("div"), head = document.createElement("div"), body = document.createElement("div"); Object.assign(body.style, sectionBodyStyle()); el.append(head, body);
  const root = createRoot(head); let cur = o;
  const draw = () => { body.style.display = cur.open ? "" : "none"; root.render(<SectionHead title={cur.title} open={cur.open} count={cur.count} testId={cur.testId} onToggle={() => { cur = { ...cur, open: !cur.open }; draw(); cur.onToggle?.(cur.open); }} />); }; draw();
  return { el, body, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}

/** Calls `cb(width, height)` when the element's box changes size (at most once per animation frame) and once at start. Returns a function that stops it. */
export function onPanelResize(el: Element, cb: (w: number, h: number) => void): () => void {
  let raf = 0, last = "";
  const fire = () => { raf = 0; const r = el.getBoundingClientRect(); const k = `${Math.round(r.width)}x${Math.round(r.height)}`; if (k !== last) { last = k; cb(Math.round(r.width), Math.round(r.height)); } };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(fire); };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null; ro?.observe(el); schedule();
  return () => { ro?.disconnect(); if (raf) cancelAnimationFrame(raf); };
}
