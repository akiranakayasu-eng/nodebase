import { createRoot } from "react-dom/client";
import { ActionButton, ToggleButton } from "./Controls";

/**
 * Base buttons for panels that draw by hand (plain DOM, no React). The same ActionButton / ToggleButton the rest of the app uses, so look, 24 px hit target and
 * position-invariance rules hold; the panel just gets an element to append and an `update` to change it.
 */
export interface DomButtonOptions { label: string; title?: string; testId?: string; disabled?: boolean; onClick(): void }
export interface DomToggleOptions { label: string; title?: string; testId?: string; disabled?: boolean; on: boolean; onToggle(): void }
export interface DomWidget<T> { el: HTMLSpanElement; update(patch: Partial<T>): void; dispose(): void }

function mount<T>(initial: T, view: (o: T) => React.ReactNode): DomWidget<T> {
  const el = document.createElement("span"); el.style.display = "inline-flex";
  const root = createRoot(el); let cur = initial;
  const draw = () => root.render(view(cur)); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}

export function domActionButton(o: DomButtonOptions): DomWidget<DomButtonOptions> {
  return mount(o, (c) => <ActionButton onClick={c.onClick} testId={c.testId} title={c.title} disabled={c.disabled}>{c.label}</ActionButton>);
}
export function domToggleButton(o: DomToggleOptions): DomWidget<DomToggleOptions> {
  return mount(o, (c) => <ToggleButton on={c.on} onToggle={c.onToggle} testId={c.testId} title={c.title} disabled={c.disabled}>{c.label}</ToggleButton>);
}

/** Calls `cb(width, height)` when the element's box changes size (at most once per animation frame) and once at start. Returns a function that stops it. */
export function onPanelResize(el: Element, cb: (w: number, h: number) => void): () => void {
  let raf = 0, last = "";
  const fire = () => { raf = 0; const r = el.getBoundingClientRect(); const k = `${Math.round(r.width)}x${Math.round(r.height)}`; if (k !== last) { last = k; cb(Math.round(r.width), Math.round(r.height)); } };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(fire); };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null; ro?.observe(el); schedule();
  return () => { ro?.disconnect(); if (raf) cancelAnimationFrame(raf); };
}
