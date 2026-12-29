// Commands: one definition of a function that can appear in the OS menu bar, in a right-click menu and on an icon button (Akira 12/19: "use the OS menu like After Effects;
// do not lean on buttons; keep a function as an icon only, or in a right-click menu"). The base knows no app: a panel or an app registers commands by id.
// コマンド: 1 つの定義が、OS メニューバー・右クリックメニュー・アイコンボタンのどれにも出せる。基盤はアプリを知らない。
import { createRoot, type Root } from "react-dom/client";
import { tr } from "./i18n";
import { ContextMenu, type ContextItem } from "./ContextMenu";

export interface Command {
  /** Unique id, e.g. "timeline.addMarker". */
  id: string;
  /** Top-level OS menu this command lives in ("File", "Edit", "Timeline" …). Several panels may add to the same menu; commands of one `group` stay together, groups are separated by a line. */
  menu: string; group?: number;
  /** Put it inside a submenu of that menu (e.g. "Open Recent" under File). Commands with the same `submenu` share one. The OS menu bar only; right-click menus list them flat. */
  submenu?: string;
  ja: string; en: string;
  /** Electron accelerator, e.g. "CmdOrCtrl+Shift+M". Optional. */
  accelerator?: string;
  /** Whether it can run now (default true). The OS menu and right-click menu grey it; call `notifyCommands()` when it changes. */
  enabled?(): boolean;
  /** A check mark in front (a mode that is on). */
  checked?(): boolean;
  run(): void;
}
const registry = new Map<string, Command>(); const subs = new Set<() => void>(); let ver = 0, timer: ReturnType<typeof setTimeout> | null = null;
const label = (c: Command) => tr(c.ja, c.en);
/** Register (or replace) a command. Returns a function that removes it. */
export function registerCommand(c: Command): () => void { registry.set(c.id, c); changed(); return () => { if (registry.get(c.id) === c) { registry.delete(c.id); changed(); } }; }
export const commandList = (): Command[] => [...registry.values()];
export const getCommand = (id: string): Command | undefined => registry.get(id);
export const commandVersion = (): number => ver;
export const subscribeCommands = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const isEnabled = (c: Command): boolean => c.enabled?.() !== false;
export function runCommand(id: string): void { const c = registry.get(id); if (c && isEnabled(c)) c.run(); }
/** Tell the menus that an `enabled()` / `checked()` / label changed. Cheap: the OS menu is rebuilt at most once per 100 ms. */
export function notifyCommands(): void { changed(); }
function changed(): void { ver++; subs.forEach((f) => f()); if (timer) return; timer = setTimeout(() => { timer = null; syncOsMenu(); }, 100); }

interface OsBridge { set(model: OsMenuEntry[]): void; onRun(cb: (id: string) => void): void }
export interface OsMenuEntry { id: string; menu: string; group: number; submenu?: string; label: string; accelerator?: string; enabled: boolean; checked: boolean }
/** What the OS menu bar should show now (also used by tests and by hosts without an OS menu). */
export function osMenuModel(): OsMenuEntry[] { return commandList().map((c) => ({ id: c.id, menu: c.menu, group: c.group ?? 0, ...(c.submenu ? { submenu: c.submenu } : {}), label: label(c), ...(c.accelerator ? { accelerator: c.accelerator } : {}), enabled: isEnabled(c), checked: !!c.checked?.() })); }
let wired = false;
function syncOsMenu(): void {
  const b = (globalThis as unknown as { nodebaseMenu?: OsBridge }).nodebaseMenu; if (!b) return;
  if (!wired) { wired = true; b.onRun((id) => runCommand(id)); }
  const m = osMenuModel(), k = JSON.stringify(m); if (k === lastSent) return; lastSent = k; // the OS menu is rebuilt only when something in it changed
  b.set(m);
}
let lastSent = "";

/** Context-menu items for commands (in the given order; `null` makes a separator before the next one). Disabled ones stay in place, greyed. */
export function commandItems(ids: (string | null)[]): ContextItem[] {
  const out: ContextItem[] = []; let sep = false;
  for (const id of ids) { if (id === null) { sep = true; continue; } const c = registry.get(id); if (!c) continue; out.push({ id: c.id, label: `${c.checked?.() ? "✓ " : ""}${label(c)}${c.accelerator ? `  ${c.accelerator.replace("CmdOrCtrl", "⌘/Ctrl")}` : ""}`, run: () => c.run(), disabled: !isEnabled(c), sep }); sep = false; }
  return out;
}

let host: { el: HTMLDivElement; root: Root } | null = null;
/**
 * Open a right-click menu at the pointer. Call it from an `onContextMenu` handler: `showContextMenu(e, commandItems(["timeline.addMarker", null, "timeline.remove"]), "Marker")`.
 * It is drawn over the UI (position: fixed), so nothing moves; Esc or a click elsewhere closes it.
 */
export function showContextMenu(e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation?(): void }, items: ContextItem[], title?: string): void {
  e.preventDefault(); e.stopPropagation?.(); if (!items.length) return;
  if (!host) { const el = document.createElement("div"); el.setAttribute("data-nb-context-host", ""); document.body.appendChild(el); host = { el, root: createRoot(el) }; }
  // The menu lives in <body>, outside the app root where the theme variables (--nb-*, --uw-*) are set: carry them over from the app root under the pointer, so the menu is themed like the app.
  const src = (document.elementFromPoint?.(e.clientX, e.clientY)?.closest?.(".nb-app") ?? document.querySelector(".nb-app")) as HTMLElement | null; const dst = host.el;
  for (const k of [...dst.style as unknown as string[]]) if (k.startsWith("--")) dst.style.removeProperty(k); dst.style.fontFamily = ""; dst.style.fontSize = ""; dst.style.lineHeight = "";
  if (src) { for (const k of [...src.style as unknown as string[]]) if (k.startsWith("--")) dst.style.setProperty(k, src.style.getPropertyValue(k)); dst.style.colorScheme = src.style.colorScheme; { const cs = getComputedStyle(src); dst.style.fontFamily = cs.fontFamily; dst.style.fontSize = cs.fontSize; dst.style.lineHeight = cs.lineHeight; } dst.className = "nb-app"; const th = src.closest("[data-theme]")?.getAttribute("data-theme"); if (th) dst.setAttribute("data-theme", th); }
  const close = () => host?.root.render(<></>);
  host.root.render(<ContextMenu items={items} screen={{ x: e.clientX, y: e.clientY }} title={title} onClose={close} />);
}

// For hosts and screen tests without an OS menu: run a command by id, read the menu model. (A host with an OS menu uses the nodebaseMenu bridge above.)
if (typeof window !== "undefined") (window as unknown as { nodebaseCommands?: unknown }).nodebaseCommands = { run: runCommand, model: osMenuModel };
