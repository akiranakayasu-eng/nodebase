// The Header's "Learn" entry (called Demo before ui 0.81): a button that opens a small list on top of the page (it never pushes anything down): the depth (1 Overview / 2 Hands-on / 3 Deep dive) and the app's scenarios.
// It shows only when the app has installed a demo (installAppDemo), so an app without one has no button. Nothing here reaches equipment: the demo itself is always a dry run.
import { useEffect, useRef, useState } from "react";
import { tr, useLang } from "./i18n";
import type { InstalledDemo } from "./AppDemo";

type W = Window & { __nbDemo?: InstalledDemo };
export function DemoButton({ btn }: { btn: React.CSSProperties }) {
  useLang(); const [demo, setDemo] = useState<InstalledDemo | undefined>((window as W).__nbDemo); const [open, setOpen] = useState(false); const [depth, setDepth] = useState<1 | 2 | 3>(2); const box = useRef<HTMLSpanElement>(null);
  useEffect(() => { const f = () => setDemo((window as W).__nbDemo); window.addEventListener("nb-demo-installed", f); return () => window.removeEventListener("nb-demo-installed", f); }, []);
  useEffect(() => {
    if (!open) return; const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key); return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  if (!demo) return null;
  const lang = (localStorage.getItem("nodebase-lang") === "ja" ? "ja" : "en") as "ja" | "en";
  const depths: { d: 1 | 2 | 3; ja: string; en: string }[] = [{ d: 1, ja: "1 俯瞰", en: "1 Overview" }, { d: 2, ja: "2 触れる", en: "2 Hands-on" }, { d: 3, ja: "3 細かい調整", en: "3 Deep dive" }];
  const item = { ...btn, width: "100%", justifyContent: "flex-start", border: "none" } as React.CSSProperties;
  return (
    <span ref={box} style={{ position: "relative", display: "inline-flex" }} data-testid="demo-menu">
      <button data-testid="header-demo" aria-haspopup="menu" aria-expanded={open} title={tr("学ぶ: 自動デモ（ドライラン。実機には送りません）", "Learn: auto demo (dry run, nothing is sent to equipment)")} onClick={() => setOpen((o) => !o)} style={btn} aria-label={tr("学ぶ", "Learn")}>{"▶"}<span className="nb-demo-label">{" " + tr("学ぶ", "Learn")}</span></button>
      {open && (
        <div role="menu" data-testid="demo-popup" style={{ position: "absolute", top: "100%", left: 0, zIndex: 50, width: "16rem", marginTop: "var(--nb-space-1)", padding: "var(--nb-space-1)", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", boxShadow: "var(--nb-shadow)" }}>
          <div style={{ display: "flex", gap: "var(--nb-space-1)" }}>{depths.map((x) => <button key={x.d} data-testid={`demo-depth-${x.d}`} aria-pressed={depth === x.d} onClick={() => setDepth(x.d)} style={{ ...btn, flex: 1, justifyContent: "center", padding: "0 var(--nb-space-1)", background: depth === x.d ? "var(--nb-accent)" : "transparent", color: depth === x.d ? "var(--nb-on-accent)" : "var(--nb-fg)" }}>{tr(x.ja, x.en)}</button>)}</div>
          {demo.list.map((s) => <button key={s.id} role="menuitem" data-testid={`demo-start-${s.id}`} onClick={() => { setOpen(false); demo.start(s.id, { depth, lang }); }} style={item}>{"▶ " + (s.title[lang] || s.id)}</button>)}
        </div>
      )}
    </span>
  );
}
