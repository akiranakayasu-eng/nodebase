// Which plugins are switched off (Preferences → Plugins). Kept per user (this device); read at start-up, so a change applies after a reload.
// オフにしたプラグイン。使う人ごと（この端末）に保存し、起動時に読むので、変更は再読み込みで反映される。
const KEY = "nodebase-plugins-off";
export function pluginsOff(): string[] { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function setPluginsOff(ids: string[]): void { try { localStorage.setItem(KEY, JSON.stringify([...new Set(ids)])); } catch { /* private mode */ } window.dispatchEvent(new Event("nodebase:plugins-changed")); }
