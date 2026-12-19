import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { DemoAction, DemoHost, DemoStep, DemoTarget, DemoWait, createDemoRunner } from "../../demo/src";

type Runner = ReturnType<typeof createDemoRunner>;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** What the DOM side of a demo needs from the app: the tools (the assistant's registry) and the demo project's snapshot / restore. Everything else is found by data-testid. */
export interface DomDemoHostOptions {
  callTool: DemoHost["callTool"]; snapshot: DemoHost["snapshot"]; restore: DemoHost["restore"];
  /** Look elements up here (default: document). */
  root?: Document;
  /** One simulation frame in ms (frames waits use it; default 1000/60). Tests may pass 0. */
  frameMs?: number;
}
export interface DemoStage { target: DemoTarget | null; mode: "do" | "point"; caption: string | null; note: string | null; cursor: { x: number; y: number } | null; pulse: number }
const stage: DemoStage = { target: null, mode: "do", caption: null, note: null, cursor: null, pulse: 0 };
let stageVer = 0; const stageSubs = new Set<() => void>(); const bumpStage = () => { stageVer++; stageSubs.forEach((f) => f()); };

/** The browser side of a demo: lights targets, shows captions, moves a pretend cursor and performs UI gestures. It draws only in the overlay layer, so no app part moves. */
export function createDomDemoHost(o: DomDemoHostOptions): DemoHost {
  const doc = o.root ?? document; const frameMs = o.frameMs ?? 1000 / 60;
  const find = (testid: string) => doc.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testid)}"]`);
  const elOf = (t: DemoTarget | null): HTMLElement | null => (t && "testid" in t ? find(t.testid) : t && "panel" in t ? find(t.panel) : t && "node" in t ? doc.querySelector<HTMLElement>(`[data-id="${CSS.escape(t.node)}"]`) : null);
  const centre = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const need = (testid: string) => { const el = find(testid); if (!el) throw new Error(`demo: no element with data-testid "${testid}"`); return el; };
  const fire = (el: HTMLElement, type: string, init: PointerEventInit & MouseEventInit = {}) => el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, ...init }));
  const moveTo = async (el: HTMLElement) => { const c = centre(el); stage.cursor = c; stage.pulse++; bumpStage(); await sleep(260); return c; };
  return {
    callTool: o.callTool, snapshot: o.snapshot, restore: o.restore,
    highlight(target, mode) { stage.target = target; stage.mode = mode; const el = elOf(target); if (el) { el.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } bumpStage(); },
    caption(text, note) { stage.caption = text; stage.note = note; bumpStage(); },
    async wait(w: DemoWait, speed) { await sleep(("ms" in w ? w.ms : w.frames * frameMs) / Math.max(0.1, speed)); },
    async ui(a: Exclude<DemoAction, { tool: string }>) {
      if (a.ui === "key") { const t = (doc.activeElement as HTMLElement | null) ?? doc.body; for (const k of a.keys.split("+")) t.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: k, bubbles: true })); return; }
      const el = need(a.testid); const c = await moveTo(el);
      if (a.ui === "click") { fire(el, "pointerdown", { clientX: c.x, clientY: c.y }); fire(el, "pointerup", { clientX: c.x, clientY: c.y }); el.click(); return; }
      if (a.ui === "type") {
        el.click(); await sleep(60); const input = (doc.activeElement instanceof HTMLInputElement ? doc.activeElement : el.querySelector("input") ?? (el instanceof HTMLInputElement ? el : null)) as HTMLInputElement | null; if (!input) throw new Error(`demo: ${a.testid} has no input to type into`);
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!; set.call(input, a.text); input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); input.blur(); return;
      }
      const to = "testid" in a.to ? centre(need(a.to.testid)) : { x: c.x + a.to.dx, y: c.y + a.to.dy };
      fire(el, "pointerdown", { clientX: c.x, clientY: c.y }); for (let i = 1; i <= 8; i++) { const x = c.x + ((to.x - c.x) * i) / 8, y = c.y + ((to.y - c.y) * i) / 8; stage.cursor = { x, y }; bumpStage(); fire(el, "pointermove", { clientX: x, clientY: y }); await sleep(24); } fire(el, "pointerup", { clientX: to.x, clientY: to.y });
    },
  };
}
export const demoStageStep = (_s: DemoStep | null) => undefined;

const BAR_H = "var(--nb-ctl-h)";
/**
 * The demo layer over the app: a dim veil with a frame around the target, a caption box, a pretend cursor and a fixed control bar (play / pause, back, next, speed, depth, EN/JA, stop).
 * It is a separate fixed layer: it changes the size or position of no app part (rule STAB1). Only the bar takes the pointer; everything else lets it through, so the app can be touched while paused.
 */
export function DemoOverlay({ runner, onClose, testId = "demo" }: { runner: Runner; onClose?(): void; testId?: string }) {
  const s = useSyncExternalStore((f) => runner.subscribe(f), () => runner.state, () => runner.state);
  useSyncExternalStore((f) => { stageSubs.add(f); return () => { stageSubs.delete(f); }; }, () => stageVer, () => stageVer);
  const [, force] = useState(0); useEffect(() => { const h = () => force((n) => n + 1); window.addEventListener("resize", h); window.addEventListener("scroll", h, true); const t = setInterval(h, 250); return () => { window.removeEventListener("resize", h); window.removeEventListener("scroll", h, true); clearInterval(t); }; }, []);
  const target = stage.target; const el = target ? (("testid" in target ? document.querySelector(`[data-testid="${CSS.escape(target.testid)}"]`) : "panel" in target ? document.querySelector(`[data-testid="${CSS.escape(target.panel)}"]`) : document.querySelector(`[data-id="${CSS.escape(target.node)}"]`)) as HTMLElement | null) : null;
  const r = el?.getBoundingClientRect(); const pad = 4; const ja = s.lang === "ja"; const playing = s.status === "playing";
  const btn: React.CSSProperties = { height: BAR_H, minWidth: BAR_H, padding: "0 var(--nb-space-2)", font: "inherit", fontSize: "var(--nb-font-1)", cursor: "pointer", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxSizing: "border-box" };
  // What is on (playing, the chosen depth) is solid accent colour with dark text, never pale; what is off is plain and dimmer. Sizes never change with the state.
  const on = (b: boolean): React.CSSProperties => ({ ...btn, ...(b ? { background: "var(--nb-accent)", color: "var(--nb-on-accent)", borderColor: "var(--nb-accent)", fontWeight: 700 } : { color: "var(--nb-muted)", background: "var(--nb-panel)" }) });
  const accentText: React.CSSProperties = { color: "var(--nb-accent)", fontWeight: 700 };
  const names = ["Overview", "Hands-on", "Deep dive"]; const namesJa = ["俯瞰", "触れる", "細かい調整"];
  const layer = <div data-testid={testId} data-demo-layer="" className="nb-app" style={{ position: "fixed", inset: 0, zIndex: 2000, pointerEvents: "none", font: "inherit", color: "var(--nb-fg)" }}>
    {r && <div data-testid={`${testId}-frame`} data-mode={stage.mode} style={{ position: "fixed", left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2, boxSizing: "border-box", border: "calc(var(--nb-border-w) * 2) solid var(--nb-accent)", borderRadius: "var(--nb-radius)", boxShadow: "0 0 0 100vmax color-mix(in srgb, var(--nb-bg) 40%, transparent)", pointerEvents: "none" }} />}
    {!r && (playing || s.status === "paused") && <div style={{ position: "fixed", inset: 0, background: "color-mix(in srgb, var(--nb-bg) 30%, transparent)" }} />}
    {stage.cursor && <div data-testid={`${testId}-cursor`} aria-hidden style={{ position: "fixed", left: stage.cursor.x, top: stage.cursor.y, width: 14, height: 14, marginLeft: -3, marginTop: -3, transition: "left 240ms ease-out, top 240ms ease-out", borderRadius: "50%", background: "var(--nb-accent)", border: "calc(var(--nb-border-w) * 2) solid var(--nb-bg)", boxShadow: "0 0 0 calc(var(--nb-border-w) * 2) var(--nb-accent)" }} />}
    <div style={{ position: "fixed", left: 0, right: 0, bottom: `calc(${BAR_H} + var(--nb-space-3) * 2)`, display: "grid", placeItems: "center", pointerEvents: "none" }}>
      <div data-testid={`${testId}-caption`} style={{ boxSizing: "border-box", width: "min(44rem, calc(100vw - 2rem))", minHeight: "4.5rem", maxHeight: "9rem", overflow: "hidden", padding: "var(--nb-space-2) var(--nb-space-3)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-lg)", boxShadow: "var(--nb-shadow)", visibility: stage.caption || stage.note ? "visible" : "hidden" }}>
        <div>{stage.caption ?? ""}</div>{stage.note && <div style={{ marginTop: "var(--nb-space-1)", color: "var(--nb-warn)", fontSize: "var(--nb-font-1)" }}>{stage.note}</div>}
      </div>
    </div>
    <div data-testid={`${testId}-bar`} style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "var(--nb-space-3)", display: "flex", gap: "var(--nb-space-1)", alignItems: "center", padding: "var(--nb-space-1)", boxSizing: "border-box", height: `calc(${BAR_H} + var(--nb-space-2))`, background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-lg)", boxShadow: "var(--nb-shadow)", pointerEvents: "auto", whiteSpace: "nowrap" }}>
      <button type="button" data-testid={`${testId}-back`} style={btn} title={ja ? "前の手順（←）" : "Back (←)"} onClick={() => void runner.back()}>⏮</button>
      <button type="button" data-testid={`${testId}-play`} style={{ ...(playing ? on(true) : { ...btn, ...accentText, borderColor: "var(--nb-accent)" }), width: "4.5rem" }} title="Space" onClick={() => (playing ? runner.pause() : runner.play())}>{playing ? (ja ? "⏸ 停止" : "⏸ Pause") : (ja ? "▶ 再生" : "▶ Play")}</button>
      <button type="button" data-testid={`${testId}-next`} style={btn} title={ja ? "次の手順（→）" : "Next (→)"} onClick={() => void runner.next()}>⏭</button>
      <span data-testid={`${testId}-chapters`} aria-label={ja ? "章" : "Chapters"} style={{ flex: "0 0 auto", width: "5rem", height: "var(--nb-space-2)", display: "flex", gap: "var(--nb-space-1)", alignItems: "stretch", overflow: "hidden" }}>
        {Array.from({ length: Math.max(1, s.chapters) }, (_, i) => <span key={i} data-testid={`${testId}-chapter-${i}`} data-state={i < s.chapter ? "done" : i === s.chapter ? "current" : "next"} title={`${i + 1} / ${s.chapters}`} style={{ flex: 1, minWidth: 0, borderRadius: "var(--nb-radius-sm)", background: i === s.chapter ? "var(--nb-accent)" : i < s.chapter ? "color-mix(in srgb, var(--nb-accent) 50%, var(--nb-panel))" : "var(--nb-line)" }} />)}
      </span>
      <span data-testid={`${testId}-pos`} style={{ width: "5rem", textAlign: "center", fontVariantNumeric: "tabular-nums", fontSize: "var(--nb-font-1)" }}>{Math.min(s.step + 1, s.total)} / {s.total}</span>
      {[1, 2, 3].map((d) => <button key={d} type="button" data-testid={`${testId}-depth-${d}`} aria-pressed={s.depth === d} style={{ ...on(s.depth === d), width: "5.5rem" }} onClick={() => runner.setDepth(d as 1 | 2 | 3)}>{d} {ja ? namesJa[d - 1] : names[d - 1]}</button>)}
      <button type="button" data-testid={`${testId}-speed`} style={{ ...btn, ...accentText, width: "3.5rem" }} title={ja ? "速さ" : "Speed"} onClick={() => runner.setSpeed(s.speed >= 2 ? 0.5 : s.speed >= 1 ? 2 : 1)}>{s.speed}×</button>
      <button type="button" data-testid={`${testId}-lang`} style={{ ...btn, ...accentText, width: "3rem" }} onClick={() => runner.setLang(ja ? "en" : "ja")}>{ja ? "JA" : "EN"}</button>
      <button type="button" data-testid={`${testId}-stop`} style={btn} title="Esc" onClick={() => { runner.stop(); onClose?.(); }}>✕</button>
    </div>
    {s.status === "failed" && <div role="alert" data-testid={`${testId}-error`} style={{ position: "fixed", top: "var(--nb-space-3)", left: "50%", transform: "translateX(-50%)", padding: "var(--nb-space-2) var(--nb-space-3)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-warn)", color: "var(--nb-warn)", borderRadius: "var(--nb-radius)", pointerEvents: "auto" }}>{s.error}</div>}
  </div>;
  const keys = useRef(runner); keys.current = runner;
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable]")) return; const r2 = keys.current; if (e.code === "Space") { e.preventDefault(); r2.state.status === "playing" ? r2.pause() : r2.play(); } else if (e.code === "ArrowRight") void r2.next(); else if (e.code === "ArrowLeft") void r2.back(); else if (e.code === "Escape") { r2.stop(); onClose?.(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  // into the app root (it carries the theme variables) so the layer looks like the app; a fixed layer does not take part in the page flow
  return createPortal(layer, (document.querySelector(".nb-app") as HTMLElement | null) ?? document.body);
}
