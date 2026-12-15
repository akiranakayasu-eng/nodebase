// Right-click menu: shows common items (base) + items an app adds through `contextItems` (plugin point). No app names here.
// 右クリックメニュー: 共通の項目（基盤）と、アプリが contextItems で足す項目。
import { useEffect, useRef } from "react";

export interface ContextTarget { kind: "node" | "edge" | "pane"; id?: string }
export interface ContextItem { id: string; label: string; run(): void; disabled?: boolean; reason?: string; danger?: boolean; sep?: boolean }

export function ContextMenu({ items, screen, onClose, onType, title }: { title?: string; items: ContextItem[]; screen: { x: number; y: number }; onClose(): void; onType?(ch: string): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (onType && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); onType(e.key); } };
    window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); };
  }, [onClose, onType]);
  // keep the menu inside the window
  const W = 240, H = items.length * 30 + 12 + (title ? 28 : 0);
  const left = Math.max(4, Math.min(screen.x, window.innerWidth - W - 4)), top = Math.max(4, Math.min(screen.y, window.innerHeight - H - 4));
  return (
    <div ref={ref} role="menu" data-testid="context-menu" style={{ position: "fixed", left, top, width: W, zIndex: 50, padding: 4, background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 8, boxShadow: "var(--nb-shadow)", fontSize: "var(--nb-font-body)" }}
      onContextMenu={(e) => e.preventDefault()}>
      {title && <div data-testid="ctx-title" style={{ padding: "var(--nb-space-1) var(--nb-space-3) var(--nb-space-2)", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", borderBottom: "var(--nb-border-w) solid var(--nb-line)", marginBottom: "var(--nb-space-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>}
      {items.map((it) => (
        <div key={it.id}>
          {it.sep && <div style={{ height: 1, background: "var(--nb-line)", margin: "var(--nb-space-1) 0" }} />}
          <button role="menuitem" data-testid={`ctx-${it.id}`} disabled={it.disabled} title={it.disabled ? it.reason : undefined}
            onClick={() => { if (it.disabled) return; onClose(); it.run(); }}
            style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 8, padding: "var(--nb-space-2) var(--nb-space-3)", background: "transparent", border: 0, borderRadius: 6, textAlign: "left", cursor: it.disabled ? "default" : "pointer",
              color: it.disabled ? "var(--nb-muted)" : it.danger ? "var(--nb-warn)" : "var(--nb-fg)", opacity: it.disabled ? 0.7 : 1 }}>
            <span>{it.label}</span>{it.disabled && it.reason && <span style={{ fontSize: "var(--nb-font-section)" }}>{it.reason}</span>}
          </button>
        </div>
      ))}
    </div>
  );
}
