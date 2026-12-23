// "What you can do now" bar: one fixed-height row at the bottom of the window (as Blender's status bar). Panels and plugins say which
// operations are available at the moment; the bar never changes height and never wraps, so nothing moves when the hints change.
// Neutral: words and keys only. An app turns it on with the App's `hintBar` prop and sets the hints (setHints or window.nodebaseHints.set).
import { useSyncExternalStore } from "react";
import { tr, useLang } from "./i18n";

/** One hint: what to do (`keys`: the key, mouse button or gesture; optional) and what happens. */
export interface Hint { keys?: string; ja: string; en: string }
const lists = new Map<string, Hint[]>(); let ver = 0; const subs = new Set<() => void>();
const emit = () => { ver++; subs.forEach((f) => f()); };
const clean = (list: unknown): Hint[] => (Array.isArray(list) ? list : []).filter((h): h is Hint => !!h && typeof h === "object" && typeof (h as Hint).en === "string" && (h as Hint).en.length > 0).map((h) => ({ ...(h.keys ? { keys: String(h.keys) } : {}), ja: String(h.ja ?? h.en), en: h.en }));
/** Replace the hints of one owner (a panel id, a mode, "app"). Owners are shown in the order they first set hints. */
export function setHints(list: Hint[], owner = "app"): void { const next = clean(list); if (JSON.stringify(lists.get(owner) ?? []) === JSON.stringify(next) && lists.has(owner)) return; lists.set(owner, next); emit(); }
export function clearHints(owner = "app"): void { if (lists.delete(owner)) emit(); }
/** Every hint to show now, owners in order. */
export const currentHints = (): Hint[] => [...lists.values()].flat();
export function useHints(): Hint[] { useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver, () => ver); return currentHints(); }

/** The bar. `label` names it (default "Now" / "いまできること"). Always one row of the control height, also when there is no hint. */
export function HintBar({ label }: { label?: { ja: string; en: string } }) {
  useLang(); const hints = useHints();
  return <div data-testid="hint-bar" role="status" aria-live="off" style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "flex", alignItems: "center", gap: "var(--nb-space-3)", padding: "0 var(--nb-space-2)", overflow: "hidden", whiteSpace: "nowrap", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>
    <span style={{ flexShrink: 0, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label ? tr(label.ja, label.en) : tr("いまできること", "Now")}</span>
    {hints.map((h, i) => <span key={i} data-testid="hint" style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)", minWidth: 0, flexShrink: i === hints.length - 1 ? 1 : 0, overflow: "hidden", textOverflow: "ellipsis" }}>
      {h.keys && <kbd style={{ font: "inherit", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", padding: "0 var(--nb-space-1)" }}>{h.keys}</kbd>}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{tr(h.ja, h.en)}</span>
    </span>)}
  </div>;
}

// A plugin can set hints without importing this module: window.nodebaseHints.set(list, owner).
if (typeof window !== "undefined") (window as unknown as { nodebaseHints?: unknown }).nodebaseHints = { set: setHints, clear: clearHints, list: currentHints };
