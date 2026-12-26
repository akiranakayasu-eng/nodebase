// Right-click menu: shows common items (base) + items an app adds through `contextItems` (plugin point). No app names here.
// 右クリックメニュー: 共通の項目（基盤）と、アプリが contextItems で足す項目。
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMenuAim } from "./menuAim";

export interface ContextTarget { kind: "node" | "edge" | "pane"; id?: string }
export interface ContextItem { id: string; label: string; run(): void; disabled?: boolean; reason?: string; danger?: boolean; sep?: boolean; /** A switch row: draws the same on/off dot as a toggle in the other menus (`run` flips it). */ checked?: boolean; /** A submenu: opens beside this item (right, or left when there is no room) and stays inside the window. */ children?: ContextItem[] }

const W = 240, ROW = 30;
/** Place a box of (w, h) beside an anchor rect: to the right when it fits, else to the left, else clamped; vertically inside the window. */
export function placeBeside(r: { left: number; right: number; top: number }, w: number, h: number, vw: number, vh: number): { left: number; top: number } {
  const left = r.right + w + 4 <= vw ? r.right - 2 : r.left - w + 2 >= 4 ? r.left - w + 2 : Math.max(4, vw - w - 4);
  return { left, top: Math.max(4, Math.min(r.top - 4, vh - h - 4)) };
}
function Menu({ items, left, top, title, subKey, onClose, onSub, level }: { items: ContextItem[]; left: number; top: number; title?: string; subKey: string; onClose(): void; onSub(id: string, rect: DOMRect | null, level: number): void; level: number }) {
  const H = Math.min(window.innerHeight - 8, items.length * ROW + 12 + (title ? 28 : 0));
  const box = useRef<HTMLDivElement>(null), aim = useMenuAim();   // a slanted move to the open submenu does not close or switch it (menuAim.ts)
  // The real size is measured after drawing (the width is the longest row's, and it can still change once the labels are put in the
  // chosen language): the menu is moved up and left just enough to stay inside the window, and scrolls only when taller than the window.
  useLayoutEffect(() => { const el = box.current; if (!el) return; el.style.maxHeight = `${window.innerHeight - 8}px`;
    const fit = () => { const { height: h, width: w } = el.getBoundingClientRect(); el.style.top = `${Math.max(4, Math.min(top, window.innerHeight - h - 4))}px`; el.style.left = `${Math.max(4, Math.min(left, window.innerWidth - w - 4))}px`; };
    fit(); if (typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); });
  return (
    <div ref={box} {...aim.menu} role="menu" data-testid={level ? `context-submenu-${level}` : "context-menu"} data-ctx-level={level} style={{ position: "fixed", left, top, width: "max-content", minWidth: W / 2, maxWidth: "calc(100vw - var(--nb-space-2))", boxSizing: "border-box", maxHeight: H, overflowY: "auto", zIndex: 50 + level, display: "flex", flexDirection: "column", gap: "calc(var(--nb-space-1) / 2)", padding: "var(--nb-space-2)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap",
        // the same compact rows as the overlay menu (domOverlayMenu): one look for every menu
        fontSize: "calc(var(--nb-font-small) * 1.08)", ...({ "--nb-ctl-h": "calc(var(--nb-font-small) * 2)" } as React.CSSProperties) }}
      onContextMenu={(e) => e.preventDefault()}>
      {title && <div data-testid="ctx-title" style={{ padding: "var(--nb-space-1) var(--nb-space-3) var(--nb-space-2)", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", borderBottom: "var(--nb-border-w) solid var(--nb-line)", marginBottom: "var(--nb-space-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>}
      {items.map((it) => (
        <div key={it.id}>
          {it.sep && <div style={{ height: 1, background: "var(--nb-line)", margin: "var(--nb-space-1) 0" }} />}
          <button role={it.checked !== undefined ? "menuitemcheckbox" : "menuitem"} aria-checked={it.checked} data-testid={`ctx-${it.id}`} disabled={it.disabled} title={it.disabled ? it.reason : undefined} aria-haspopup={it.children ? "menu" : undefined} aria-expanded={it.children ? subKey === it.id : undefined}
            onPointerEnter={(e) => { const el = e.currentTarget as HTMLElement; aim.enter(e, () => document.querySelector(`[data-ctx-level="${level + 1}"]`), () => onSub(it.children && !it.disabled ? it.id : "", it.children ? el.getBoundingClientRect() : null, level)); }}
            onPointerLeave={aim.cancel}
            onClick={(e) => { aim.cancel(); if (it.disabled) return; if (it.children) { onSub(it.id, (e.currentTarget as HTMLElement).getBoundingClientRect(), level); return; } onClose(); it.run(); }}
            style={{ display: "flex", alignItems: "center", width: "100%", boxSizing: "border-box", justifyContent: "space-between", gap: "var(--nb-space-3)", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", font: "inherit", background: subKey === it.id ? "var(--nb-hover, var(--nb-line))" : "transparent", border: 0, borderRadius: "var(--nb-radius)", textAlign: "left", cursor: it.disabled ? "default" : "pointer",
              color: it.disabled ? "var(--nb-muted)" : it.danger ? "var(--nb-warn)" : "var(--nb-fg)", opacity: it.disabled ? 0.7 : 1 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" }}>{it.checked !== undefined && <span aria-hidden="true" data-dot={it.checked ? "on" : "off"} style={{ flex: "none", boxSizing: "border-box", width: "var(--nb-space-2)", height: "var(--nb-space-2)", borderRadius: "50%", border: `var(--nb-border-w) solid ${it.checked ? "var(--nb-accent)" : "var(--nb-muted)"}`, background: it.checked ? "var(--nb-accent)" : "transparent" }} />}{it.label}</span>{it.children ? <span aria-hidden style={{ color: "var(--nb-muted)" }}>▸</span> : it.disabled && it.reason && <span style={{ fontSize: "var(--nb-font-small)" }}>{it.reason}</span>}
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
