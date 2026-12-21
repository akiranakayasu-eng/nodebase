// Documents: the "recent files" list and the options an app can give for File / Edit menu behaviour. Neutral: paths and names only, no app names.
// 書類: 最近開いたファイルの一覧と、アプリが File / Edit メニューの動きを決める口。
export interface RecentEntry { path: string; name: string; at: number }
/** What an app can say about documents (all optional). */
export interface DocumentOptions {
  /** Return a reason (a short sentence) when a document must NOT be opened or replaced right now, e.g. "Disconnect from the equipment first" while connected. New / Open / Open Recent then show the reason and do nothing. */
  blockOpen?(): string | undefined;
  /** A name for the recent list in storage (default "default"): apps that keep different kinds of files use different keys. */
  recentKey?: string;
  /** How many recent files to keep (default 10). */
  max?: number;
  /** The document "New" creates, as a replacement for the current graph's contents (default: the same plugins, no nodes, no app settings). */
  newGraph?(current: import("../../core/src").Graph): import("../../core/src").Graph;
}
const k = (key = "default") => `nodebase-recent:${key}`;
export function getRecent(key?: string): RecentEntry[] {
  try { const a = JSON.parse(localStorage.getItem(k(key)) ?? "[]"); return Array.isArray(a) ? a.filter((e) => e && typeof e.path === "string" && typeof e.name === "string").map((e) => ({ path: e.path, name: e.name, at: Number(e.at) || 0 })) : []; } catch { return []; }
}
const put = (key: string | undefined, list: RecentEntry[]) => { try { localStorage.setItem(k(key), JSON.stringify(list)); } catch { /* private mode */ } window.dispatchEvent(new Event("nodebase:recent")); };
/** Put a file at the top of the list (a path already there moves up). Keeps at most `max`. */
export function addRecent(e: { path: string; name: string }, key?: string, max = 10): RecentEntry[] {
  const list = [{ path: e.path, name: e.name, at: Date.now() }, ...getRecent(key).filter((x) => x.path !== e.path)].slice(0, Math.max(1, max)); put(key, list); return list;
}
export function removeRecent(path: string, key?: string): void { put(key, getRecent(key).filter((x) => x.path !== path)); }
export function clearRecent(key?: string): void { put(key, []); }
