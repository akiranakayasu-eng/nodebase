// Full screen for every 3D / plan view (Akira 12/20: "add full screen to the 3D view; this is the UI base"). One controller on the view's CONTAINER (the picture and everything drawn over it
// come along: buttons, overlays), so rotate / zoom / pan keep working. The browser (or Electron) shows the container alone; Esc leaves, as the platform always does.
// To keep the page still, a placeholder of the container's own size takes its place while it is full screen (nothing around it moves when you enter or leave).
// 3D / 平面の表示すべてのフルスクリーン。表示の入れ物（絵と重ね表示ごと）を全画面にする。入るとき・出るときに周りの部品が動かないよう、同じ大きさの場所取りを置く。

export interface FullscreenDoc {
  fullscreenElement?: unknown; fullscreenEnabled?: boolean; createElement(tag: string): FullscreenNode;
  exitFullscreen?(): Promise<void> | void;
  addEventListener(t: string, f: (e: { key?: string; target?: unknown; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }) => void): void;
  removeEventListener(t: string, f: (e: { key?: string; target?: unknown }) => void): void;
}
export interface FullscreenNode { style: Record<string, string>; setAttribute?(k: string, v: string): void; remove?(): void }
export interface FullscreenContainer extends FullscreenNode {
  ownerDocument: FullscreenDoc; parentNode?: { insertBefore(n: unknown, ref: unknown): unknown } | null;
  requestFullscreen?(): Promise<void> | void; getBoundingClientRect(): { width: number; height: number };
  addEventListener?(t: string, f: () => void): void; removeEventListener?(t: string, f: () => void): void;
}
export interface FullscreenOptions {
  /** Called after every change (true = now full screen). The view draws again (the window also gets a resize). */
  onChange?(on: boolean): void;
  /** A key that toggles it while the pointer is over the view (default "f"; false = none). Esc always leaves. */
  key?: string | false;
}
export interface FullscreenControl {
  /** Is this view full screen now? */ on(): boolean;
  enter(): void; exit(): void; toggle(): void;
  /** Can this platform do it (the Fullscreen API exists and is allowed)? */ supported(): boolean;
  dispose(): void;
}

const live = new Set<{ el: FullscreenContainer; ctl: FullscreenControl; hover: boolean }>();
/** The view the pointer is over (or the only one), for a menu command: the control to toggle, or null. */
export function activeFullscreen(): FullscreenControl | null { const all = [...live]; return (all.find((v) => v.hover) ?? (all.length === 1 ? all[0] : undefined))?.ctl ?? null; }

export function attachFullscreen(el: FullscreenContainer, o: FullscreenOptions = {}): FullscreenControl {
  const doc = el.ownerDocument;
  if (!doc?.addEventListener) return { on: () => false, enter() {}, exit() {}, toggle() {}, supported: () => false, dispose() {} }; // no document (a test's fake DOM): nothing to do
  let ph: FullscreenNode | null = null, was = false, saved: string | null = null;
  const isOn = () => doc.fullscreenElement === el;
  const rec = { el, ctl: null as unknown as FullscreenControl, hover: false };
  const enter = () => {
    if (isOn() || !el.requestFullscreen || doc.fullscreenEnabled === false) return;
    const r = el.getBoundingClientRect(), parent = el.parentNode;
    if (parent && !ph) { ph = doc.createElement("div"); Object.assign(ph.style, { width: `${r.width}px`, height: `${r.height}px`, flex: "0 0 auto" }); ph.setAttribute?.("data-fullscreen-placeholder", "1"); parent.insertBefore(ph, el); }
    if (!el.style.background && !el.style.backgroundColor) { saved = ""; el.style.background = "var(--nb-bg, #000)"; }
    try { void Promise.resolve(el.requestFullscreen()).catch(() => { cleanup(); }); } catch { cleanup(); }
  };
  const cleanup = () => { ph?.remove?.(); ph = null; if (saved !== null) { el.style.background = saved; saved = null; } };
  const exit = () => { if (isOn()) void Promise.resolve(doc.exitFullscreen?.()); };
  const change = () => { const now = isOn(); if (now === was) return; was = now; if (!now) cleanup(); o.onChange?.(now); };
  const key = (e: { key?: string; target?: unknown; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }) => {
    const k = o.key === undefined ? "f" : o.key; if (!k || !e.key || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as { tagName?: string; isContentEditable?: boolean } | null; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName ?? "") || t.isContentEditable)) return;
    if (e.key.toLowerCase() === k.toLowerCase() && (rec.hover || isOn())) toggle();
  };
  const toggle = () => (isOn() ? exit() : enter());
  const over = () => { rec.hover = true; }, out = () => { rec.hover = false; };
  doc.addEventListener("fullscreenchange", change); doc.addEventListener("keydown", key); el.addEventListener?.("pointerenter", over); el.addEventListener?.("pointerleave", out);
  const ctl: FullscreenControl = { on: isOn, enter, exit, toggle, supported: () => !!el.requestFullscreen && doc.fullscreenEnabled !== false,
    dispose() { if (isOn()) exit(); cleanup(); doc.removeEventListener("fullscreenchange", change); doc.removeEventListener("keydown", key); el.removeEventListener?.("pointerenter", over); el.removeEventListener?.("pointerleave", out); live.delete(rec); } };
  rec.ctl = ctl; live.add(rec); return ctl;
}
