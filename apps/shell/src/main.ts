import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, safeStorage } from "electron";
import { createAnthropicTransport } from "../../../packages/assistant/src/anthropicTransport";
import path from "node:path";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";

const filters = [{ name: "nodebase", extensions: ["nodebase.json", "json"] }];

// SIGTERM / SIGINT (a script or the OS stopping the app) quit without any confirmation dialog: the windows close normally, so the page's `pagehide` stop still runs
// (every output adapter's onStop, blackout), but nothing waits for a person. Without this a stale instance could not be stopped from outside.
let forceQuit = false;
// Registered after the app is ready (earlier, Electron's own handler gets the first signal and starts a normal quit that the close guard then cancels: three processes were left on macOS).
let wantQuit = false; // a quit is under way (Cmd+Q, or the OS); if the close guard cancels it the user stays in the app
const onSignal = () => { forceQuit = true; app.quit(); setTimeout(() => app.exit(0), 3000).unref(); };
function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 800, title: "nodebase", backgroundColor: "#0d0f11", webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.cjs") } });
  // Packaged: no reload / developer-tools keys even before the menu is set (Cmd/Ctrl+R, Cmd/Ctrl+Shift+R, F5, Cmd+Alt+I, Ctrl+Shift+I, F12).
  if (app.isPackaged) win.webContents.on("before-input-event", (e, i) => { const k = i.key.toLowerCase(), mod = i.control || i.meta; if (i.type === "keyDown" && ((mod && k === "r") || k === "f5" || k === "f12" || (mod && i.alt && k === "i") || (mod && i.shift && k === "i"))) e.preventDefault(); });
  // Close guard: ask the window whether anything is unsaved or live before it closes. No answer in 1.5 s means close (a stuck page must never trap the user).
  let allow = false;
  win.on("close", (e) => {
    if (allow || forceQuit || win.webContents.isDestroyed()) return;
    e.preventDefault();
    const done = (s: { unsaved?: boolean; live?: boolean }) => { void closeAnswer(win, !!s.unsaved, !!s.live).then((ok) => { if (ok) { allow = true; win.close(); } else wantQuit = false; }); };
    const timer = setTimeout(() => { ipcMain.removeListener("nb:close-state", h); done({}); }, 1500);
    const h = (ev: Electron.IpcMainEvent, s: { unsaved?: boolean; live?: boolean }) => { if (ev.sender !== win.webContents) return; clearTimeout(timer); ipcMain.removeListener("nb:close-state", h); done(s ?? {}); };
    ipcMain.on("nb:close-state", h); win.webContents.send("nb:query-close");
  });
  void win.loadFile(path.join(__dirname, "renderer", "index.html"));
}
/** Decide with the user. Live: the window closes only after the renderer's `pagehide` stop (every adapter's onStop runs, blackout to the destinations the app used). Returns true to close. */
async function closeAnswer(win: BrowserWindow, unsaved: boolean, live: boolean): Promise<boolean> {
  if (!unsaved && !live) return true;
  const mac = process.platform === "darwin";
  const buttons = live ? [mac ? "Blackout and quit" : "Blackout and close", ...(mac ? ["Hide window (output keeps running)"] : []), "Cancel"] : ["Close without saving", "Cancel"];
  const r = await dialog.showMessageBox(win, { type: "warning", buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1, title: "nodebase", message: live ? "Output is live." : "There are unsaved changes.", detail: live ? "Closing sends blackout to the destinations in use, then closes." + (unsaved ? " Unsaved changes will be lost." : "") : "Closing now loses them. (An autosave copy is kept and offered next time.)" });
  if (r.response === buttons.length - 1) return false;
  if (live && mac && r.response === 1) { win.hide(); return false; }
  return true;
}
// View menu: zoom and full screen only. Reload and the developer tools (Cmd+R etc.) exist in an unpackaged (development) run only:
// in a packaged app Cmd+R would rebuild the window with no confirmation and wipe the live state (cue position, manual layers) and stop output (Opus check N2, 12/19).
function viewMenu(): Electron.MenuItemConstructorOptions {
  const dev = !app.isPackaged;
  const items: Electron.MenuItemConstructorOptions[] = [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }];
  if (dev) items.unshift({ role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }, { type: "separator" });
  return { label: "View", submenu: items };
}
// The OS title bar follows the in-app theme (dark by default).
nativeTheme.themeSource = "dark";
// The build (commit · ui-core version) lives in the OS Window menu, not in the app's top bar. Clicking the item copies it. A trailing + means uncommitted changes.
let buildInfo: { rev?: unknown; core?: unknown; name?: unknown } = {}; let cmdModel: { id: string; menu: string; group: number; submenu?: string; label: string; accelerator?: string; enabled: boolean; checked: boolean }[] = [];
// Menus that commands added (renderer → main): each becomes a top-level menu (or joins File / Edit / View / Window), items grouped, a line between groups. A click goes back to the renderer as the command id.
function commandMenus(): { before: Electron.MenuItemConstructorOptions[]; into: Record<string, Electron.MenuItemConstructorOptions[]> } {
  const by = new Map<string, typeof cmdModel>(); for (const c of cmdModel) { if (!by.has(c.menu)) by.set(c.menu, []); by.get(c.menu)!.push(c); }
  const sub = (list: typeof cmdModel): Electron.MenuItemConstructorOptions[] => { const out: Electron.MenuItemConstructorOptions[] = []; let g: number | null = null; const subs = new Map<string, Electron.MenuItemConstructorOptions[]>();
    for (const c of [...list].sort((a, b) => a.group - b.group)) { if (g !== null && c.group !== g) out.push({ type: "separator" }); g = c.group;
      const it: Electron.MenuItemConstructorOptions = { label: c.label, ...(c.accelerator ? { accelerator: c.accelerator } : {}), enabled: c.enabled, ...(c.checked ? { type: "checkbox" as const, checked: true } : {}), click: () => BrowserWindow.getFocusedWindow()?.webContents.send("nb:menu-run", c.id) };
      if (c.submenu) { let sm = subs.get(c.submenu); if (!sm) { sm = []; subs.set(c.submenu, sm); out.push({ label: c.submenu, submenu: sm }); } sm.push(it); } else out.push(it); } return out; };
  const own = ["File", "Edit", "View", "Window", "Help", "App"]; const before: Electron.MenuItemConstructorOptions[] = []; const into: Record<string, Electron.MenuItemConstructorOptions[]> = {};
  for (const [m, list] of by) { if (own.includes(m)) into[m] = sub(list); else before.push({ label: m, submenu: sub(list) }); }
  return { before, into };
}
function buildAppMenu(): void {
  const rev = typeof buildInfo?.rev === "string" ? buildInfo.rev.slice(0, 16) : "dev"; const core = typeof buildInfo?.core === "string" ? buildInfo.core.slice(0, 16) : "?";
  const label = `nodebase ${rev} · ui-core ${core}`; const dirty = rev.endsWith("+") || rev === "dev"; const cm = commandMenus(); const add = (m: string): Electron.MenuItemConstructorOptions[] => (cm.into[m] ? [{ type: "separator" }, ...cm.into[m]] : []);
  const tpl: Electron.MenuItemConstructorOptions[] = [
    // Preferences (command "app.preferences", menu "App") sits where the OS puts it: in the application menu on a Mac, at the end of File elsewhere.
    ...(process.platform === "darwin" ? [{ label: app.name, submenu: [{ role: "about" }, { type: "separator" }, ...(cm.into.App ?? []), { type: "separator" }, { role: "services" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] } as Electron.MenuItemConstructorOptions] : []),
    { label: "File", submenu: [...(cm.into.File ? [...cm.into.File, { type: "separator" } as Electron.MenuItemConstructorOptions] : []), ...(process.platform === "darwin" ? [] : [...(cm.into.App ?? []), { type: "separator" } as Electron.MenuItemConstructorOptions]), { role: "close" }] },
    { label: "Edit", submenu: cmdModel.some((c) => c.id === "edit.undo") ? [...(cm.into.Edit ?? []), { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] : [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }, ...add("Edit")] },
    ...cm.before,
    (() => { const v = viewMenu(); return { ...v, submenu: [...(v.submenu as Electron.MenuItemConstructorOptions[]), ...add("View")] }; })(),
    { label: "Window", submenu: [{ role: "minimize" }, { role: "zoom" }, ...add("Window"), { type: "separator" }, { label: dirty ? `${label}  (uncommitted)` : label, toolTip: "Click to copy", click: () => clipboard.writeText(label) }, { type: "separator" }, { role: "close" }] },
    ...(cm.into.Help ? [{ role: "help", submenu: cm.into.Help } as Electron.MenuItemConstructorOptions] : []),
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}
ipcMain.on("nb:build", (e, b: { rev?: unknown; core?: unknown; name?: unknown }) => {
  buildInfo = b ?? {}; buildAppMenu();
  const rev = typeof b?.rev === "string" ? b.rev.slice(0, 16) : "dev";
  BrowserWindow.fromWebContents(e.sender)?.setTitle(typeof b?.name === "string" && b.name ? b.name : `nodebase ${rev}`); // the app's own name when it gave one (the build is in the Window menu)
});
ipcMain.on("nb:menu-model", (_e, m: unknown) => { if (!Array.isArray(m) || m.length > 400) return; cmdModel = m.filter((c) => c && typeof c.id === "string" && typeof c.menu === "string" && typeof c.label === "string").map((c) => ({ id: c.id.slice(0, 80), menu: c.menu.slice(0, 40), group: Number(c.group) || 0, label: c.label.slice(0, 120), ...(typeof c.accelerator === "string" ? { accelerator: c.accelerator.slice(0, 40) } : {}), enabled: c.enabled !== false, checked: !!c.checked })); buildAppMenu(); });
// Autosave: one backup copy in the user-data folder. It is offered at the next start, and removed when the work is saved or the user declines.
const autosavePath = () => path.join(app.getPath("userData"), "autosave.nodebase.json");
ipcMain.handle("nb:autosave", async (_e, text: string) => { if (typeof text !== "string" || text.length > 64 * 1024 * 1024) return false; await fs.writeFile(autosavePath(), text, "utf8"); return true; });
ipcMain.handle("nb:autosave-read", async () => { try { const p = autosavePath(); const [text, st] = await Promise.all([fs.readFile(p, "utf8"), fs.stat(p)]); return { text, at: st.mtimeMs }; } catch { return null; } });
ipcMain.handle("nb:autosave-clear", async () => { try { await fs.unlink(autosavePath()); } catch { /* none */ } });
ipcMain.handle("nb:autosave-ask", async (e, at: number) => { const w = BrowserWindow.fromWebContents(e.sender); const opt = { type: "question" as const, buttons: ["Restore", "Discard"], defaultId: 0, cancelId: 1, title: "nodebase", message: "Restore the autosaved work?", detail: `Autosaved ${new Date(at).toLocaleString()}.` }; const r = w ? await dialog.showMessageBox(w, opt) : await dialog.showMessageBox(opt); return r.response === 0; });
// LLM assistant: the API key lives only here, encrypted with the OS keychain (safeStorage) in the user-data folder; the page can set / clear / ask "is there one" but never read it.
// The request to the Claude API is made here too. Without OS encryption the key is refused (nothing is stored in plain text).
const keyPath = () => path.join(app.getPath("userData"), "assistant-key.bin");
const readKey = async (): Promise<string | null> => { try { if (!safeStorage.isEncryptionAvailable()) return null; return safeStorage.decryptString(await fs.readFile(keyPath())); } catch { return null; } };
const assistantTransport = createAnthropicTransport({ getKey: readKey });
ipcMain.handle("nb:assist-has", async () => (await readKey()) !== null);
ipcMain.handle("nb:assist-set", async (_e, k: unknown) => { if (typeof k !== "string" || k.trim().length < 8 || k.length > 400) throw new Error("That does not look like an API key"); if (!safeStorage.isEncryptionAvailable()) throw new Error("The OS keychain is not available, so the key cannot be stored safely"); await fs.writeFile(keyPath(), safeStorage.encryptString(k.trim()), { mode: 0o600 }); });
ipcMain.handle("nb:assist-clear", async () => { try { await fs.unlink(keyPath()); } catch { /* none */ } });
ipcMain.handle("nb:assist-send", async (_e, req: { system?: unknown; messages?: unknown; tools?: unknown }) => {
  if (typeof req?.system !== "string" || !Array.isArray(req.messages) || !Array.isArray(req.tools) || JSON.stringify(req).length > 4 * 1024 * 1024) throw new Error("Bad assistant request");
  return assistantTransport.send(req as never);
});
ipcMain.on("nb:theme", (_e, theme: string) => { nativeTheme.themeSource = theme === "light" ? "light" : "dark"; });
ipcMain.handle("nb:save", async (_e, text: string) => {
  const r = await dialog.showSaveDialog({ defaultPath: "graph.nodebase.json", filters });
  if (r.canceled || !r.filePath) return false;
  await fs.writeFile(r.filePath, text, "utf8"); return true;
});
// Newer file API (remembers the path, Save writes to it, Open Recent reads a path). The renderer keeps the path; main only writes and reads what it is told, after the user picked it in a dialog (or a recent path the renderer remembered).
ipcMain.handle("nb:save-doc", async (_e, text: string, o: { path?: string; saveAs?: boolean } | undefined) => {
  if (typeof text !== "string") return null; let p = typeof o?.path === "string" && !o.saveAs ? o.path : "";
  if (!p) { const r = await dialog.showSaveDialog({ defaultPath: typeof o?.path === "string" ? o.path : "graph.nodebase.json", filters }); if (r.canceled || !r.filePath) return null; p = r.filePath; }
  await fs.writeFile(p, text, "utf8"); app.addRecentDocument(p); return { path: p };
});
ipcMain.handle("nb:open-doc", async () => { const r = await dialog.showOpenDialog({ properties: ["openFile"], filters }); if (r.canceled || !r.filePaths[0]) return null; app.addRecentDocument(r.filePaths[0]); return { text: await fs.readFile(r.filePaths[0], "utf8"), path: r.filePaths[0] }; });
ipcMain.handle("nb:open-path", async (_e, p: string) => { if (typeof p !== "string" || !p.endsWith(".json")) return null; return fs.readFile(p, "utf8"); });
ipcMain.handle("nb:open", async () => {
  const r = await dialog.showOpenDialog({ properties: ["openFile"], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFile(r.filePaths[0], "utf8");
});
// App-specific main-process code: `nodebaseAppMain` in package.json names a file (relative to the app folder) that exports `ioHandlers: Record<string, (payload) => void>`, one per IO adapter id the renderer sends to (`nodebaseIO.send(id, payload)`). The base only routes; it does not know what a handler does.
type IOHandler = (payload: unknown) => void;
let ioHandlers: Record<string, IOHandler> = {};
// Main → renderer: the app's main-process file may also export `startMain({ push })`, called once after the window exists. `push(id, payload)` reaches the renderer's `nodebaseIO.on(id, cb)`. The base only routes the payload; it does not know what it means (e.g. an app's incoming network packets).
type StartMain = (ctx: { push(id: string, payload: unknown): void }) => void;
let startMain: StartMain | undefined;
const push = (id: string, payload: unknown): void => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send("nb:io-in", id, payload); };
function loadAppMain() {
  try {
    const built = path.join(__dirname, "app-main.cjs"); // build 時に NODEBASE_APP_MAIN を指定したとき
    if (existsSync(built)) { { const m = createRequire(__filename)(built) as { ioHandlers?: Record<string, IOHandler>; startMain?: StartMain }; ioHandlers = m.ioHandlers ?? {}; startMain = m.startMain; } return; }
    const root = app.getAppPath(); const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { nodebaseAppMain?: string };
    if (!pkg.nodebaseAppMain) return;
    const mod = createRequire(__filename)(path.resolve(root, pkg.nodebaseAppMain)) as { ioHandlers?: Record<string, IOHandler>; startMain?: StartMain };
    ioHandlers = mod.ioHandlers ?? {}; startMain = mod.startMain;
  } catch (e) { console.error("nodebase: could not load the app's main-process code:", e); }
}
ipcMain.on("nb:io", (_e, id: unknown, payload: unknown) => { if (typeof id !== "string") return; const h = Object.prototype.hasOwnProperty.call(ioHandlers, id) ? ioHandlers[id] : undefined; if (!h) return; try { h(payload); } catch (e) { console.error(`nodebase: IO handler ${id} failed:`, e); } });
app.on("before-quit", () => { wantQuit = true; });
app.whenReady().then(() => { for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, onSignal); loadAppMain(); createWindow(); try { startMain?.({ push }); } catch (e) { console.error("nodebase: the app's startMain failed:", e); } app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { app.quit(); }); // closing the (last) window quits the app on every OS, macOS too (Akira 2026-12-21). The close guard above still asks about unsaved / live work first; the renderer's pagehide stop runs on the way out.
