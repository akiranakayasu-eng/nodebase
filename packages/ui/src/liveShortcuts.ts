// Show-time keyboard shortcuts, registered per mode kind (neutral: the app says which modes are "live" and what the keys do).
// Space = Go, Backspace = Back, B = Blackout. Held keys (auto-repeat) are ignored; nothing fires while a text field is being edited
// or while the app is in an edit mode (`enabled()` false).
export interface LiveShortcutOptions {
  /** True while the app is in one of its live modes and not editing. */
  enabled(): boolean;
  go?(): void; back?(): void; blackout?(): void;
  /** Where to listen (default: window). */
  target?: { addEventListener(t: string, f: (e: KeyEvent) => void): void; removeEventListener(t: string, f: (e: KeyEvent) => void): void };
}
export interface KeyEvent { key: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target?: unknown; preventDefault?(): void }
const typing = (t: unknown): boolean => { const el = t as { tagName?: string; isContentEditable?: boolean } | null; const n = el?.tagName?.toUpperCase(); return !!el && (n === "INPUT" || n === "TEXTAREA" || n === "SELECT" || el.isContentEditable === true); };
/** Returns a function that removes the shortcuts. */
export function registerLiveShortcuts(o: LiveShortcutOptions): () => void {
  const target = o.target ?? (globalThis as unknown as { addEventListener(t: string, f: (e: KeyEvent) => void): void; removeEventListener(t: string, f: (e: KeyEvent) => void): void });
  const f = (e: KeyEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || !o.enabled()) return;
    const k = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const fn = k === "Space" ? o.go : k === "Backspace" ? o.back : k === "B" ? o.blackout : undefined;
    if (fn) { e.preventDefault?.(); fn(); }
  };
  target.addEventListener("keydown", f); return () => target.removeEventListener("keydown", f);
}
