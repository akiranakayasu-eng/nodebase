// Right-click menu: shows common items (base) + items an app adds through `contextItems` (plugin point). No app names here.
// 右クリックメニュー: 共通の項目（基盤）と、アプリが contextItems で足す項目。
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface ContextTarget { kind: "node" | "edge" | "pane"; id?: string }
export interface ContextItem { id: string; label: string; run(): void; disabled?: boolean; reason?: string; danger?: boolean; sep?: boolean; /** A submenu: opens beside this item (right, or left when there is no room) and stays inside the window. */ children?: ContextItem[] }

const W = 240, ROW = 30;
/** Place a box of (w, h) beside an anchor rect: to the right when it fits, else to the left, else clamped; vertically inside the window. */
export function placeBeside(r: { left: number; right: number; top: number }, w: number, h: number, vw: number, vh: number): { left: number; top: number } {
  const left = r.right + w + 4 <= vw ? r.right - 2 : r.left - w + 2 >= 4 ? r.left - w + 2 : Math.max(4, vw - w - 4);
  return { left, top: Math.max(4, Math.min(r.top - 4, vh - h - 4)) };
}
function Menu({ items, left, top, title, subKey, onClose, onSub, level }: { items: ContextItem[]; left: number; top: number; title?: string; subKey: string; onClose(): void; onSub(id: string, rect: DOMRect | null, level: number): void; level: number }) {
  const H = Math.min(window.innerHeight - 8, items.length * ROW + 12 + (title ? 28 : 0));
  const box = useRef<HTMLDivElement>(null);
  // The real height is measured after drawing (items may wrap to two lines): the menu is moved up just enough to fit, and scrolls only when it is taller than the window.
  useLayoutEffect(() => { const el = box.current; if (!el) return; el.style.maxHeight = `${window.innerHeight - 8}px`; const h = el.getBoundingClientRect().height; el.style.top = `${Math.max(4, Math.min(top, window.innerHeight - h - 4))}px`; });
  return (
    <div ref={box} role="menu" data-testid={level ? `context-submenu-${level}` : "context-menu"} data-ctx-level={level} style={{ position: "fixed", left, top, width: W, boxSizing: "border-box", maxHeight: H, overflowY: "auto", zIndex: 50 + level, padding: 4, background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 8, boxShadow: "var(--nb-shadow)", fontSize: "var(--nb-font-body)" }}
      onContextMenu={(e) => e.preventDefault()}>
      {title && <div data-testid="ctx-title" style={{ padding: "var(--nb-space-1) var(--nb-space-3) var(--nb-space-2)", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", borderBottom: "var(--nb-border-w) solid var(--nb-line)", marginBottom: "var(--nb-space-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>}
      {items.map((it) => (
        <div key={it.id}>
          {it.sep && <div style={{ height: 1, background: "var(--nb-line)", margin: "var(--nb-space-1) 0" }} />}
          <button role="menuitem" data-testid={`ctx-${it.id}`} disabled={it.disabled} title={it.disabled ? it.reason : undefined} aria-haspopup={it.children ? "menu" : undefined} aria-expanded={it.children ? subKey === it.id : undefined}
            onPointerEnter={(e) => onSub(it.children && !it.disabled ? it.id : "", it.children ? (e.currentTarget as HTMLElement).getBoundingClientRect() : null, level)}
            onClick={(e) => { if (it.disabled) return; if (it.children) { onSub(it.id, (e.currentTarget as HTMLElement).getBoundingClientRect(), level); return; } onClose(); it.run(); }}
            style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 8, padding: "var(--nb-space-2) var(--nb-space-3)", background: subKey === it.id ? "var(--nb-node)" : "transparent", border: 0, borderRadius: 6, textAlign: "left", cursor: it.disabled ? "default" : "pointer",
              color: it.disabled ? "var(--nb-muted)" : it.danger ? "var(--nb-warn)" : "var(--nb-fg)", opacity: it.disabled ? 0.7 : 1 }}>
            <span>{it.label}</span>{it.children ? <span aria-hidden>▸</span> : it.disabled && it.reason && <span style={{ fontSize: "var(--nb-font-section)" }}>{it.reason}</span>}
          </button>
        </div>
      ))}
    </div>
  );
}

export function ContextMenu({ items, screen, onClose, onType, title }: { title?: string; items: ContextItem[]; screen: { x: number; y: number }; onClose(): void; onType?(ch: string): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [subs, setSubs] = useState<{ id: string; rect: DOMRect }[]>([]); // the open chain of submenus
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.("[data-ctx-level]")) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (onType && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); onType(e.key); } };
    window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); };
  }, [onClose, onType]);
  const onSub = (id: string, rect: DOMRect | null, level: number) => setSubs((cur) => { const keep = cur.slice(0, level); return id && rect ? [...keep, { id, rect }] : keep; });
  // keep the menu inside the window
  const H = Math.min(window.innerHeight - 8, items.length * ROW + 12 + (title ? 28 : 0));
  const left = Math.max(4, Math.min(screen.x, window.innerWidth - W - 4)), top = Math.max(4, Math.min(screen.y, window.innerHeight - H - 4));
  const chain: { items: ContextItem[]; left: number; top: number; level: number }[] = []; let cur = items;
  for (let i = 0; i < subs.length; i++) { const it = cur.find((x) => x.id === subs[i].id); if (!it?.children) break; const h = Math.min(window.innerHeight - 8, it.children.length * ROW + 12); const pos = placeBeside(subs[i].rect, W, h, window.innerWidth, window.innerHeight); chain.push({ items: it.children, ...pos, level: i + 1 }); cur = it.children; }
  return (
    <div ref={ref}>
      <Menu items={items} left={left} top={top} title={title} subKey={subs[0]?.id ?? ""} onClose={onClose} onSub={onSub} level={0} />
      {chain.map((m) => <Menu key={m.level} items={m.items} left={m.left} top={m.top} subKey={subs[m.level]?.id ?? ""} onClose={onClose} onSub={onSub} level={m.level} />)}
    </div>
  );
}
