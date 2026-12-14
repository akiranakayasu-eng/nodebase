import { app, BrowserWindow, dialog, ipcMain, nativeTheme } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";

const filters = [{ name: "nodebase", extensions: ["nodebase.json", "json"] }];

function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 800, title: "nodebase", backgroundColor: "#0d0f11", webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.cjs") } });
  void win.loadFile(path.join(__dirname, "renderer", "index.html"));
}
// The OS title bar follows the in-app theme (dark by default).
nativeTheme.themeSource = "dark";
ipcMain.on("nb:theme", (_e, theme: string) => { nativeTheme.themeSource = theme === "light" ? "light" : "dark"; });
ipcMain.handle("nb:save", async (_e, text: string) => {
  const r = await dialog.showSaveDialog({ defaultPath: "graph.nodebase.json", filters });
  if (r.canceled || !r.filePath) return false;
  await fs.writeFile(r.filePath, text, "utf8"); return true;
});
ipcMain.handle("nb:open", async () => {
  const r = await dialog.showOpenDialog({ properties: ["openFile"], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFile(r.filePaths[0], "utf8");
});
// App-specific main-process code: `nodebaseAppMain` in package.json names a file (relative to the app folder) that exports `ioHandlers: Record<string, (payload) => void>`, one per IO adapter id the renderer sends to (`nodebaseIO.send(id, payload)`). The base only routes; it does not know what a handler does.
type IOHandler = (payload: unknown) => void;
let ioHandlers: Record<string, IOHandler> = {};
function loadAppMain() {
  try {
    const built = path.join(__dirname, "app-main.cjs"); // build 時に NODEBASE_APP_MAIN を指定したとき
    if (existsSync(built)) { ioHandlers = (createRequire(__filename)(built) as { ioHandlers?: Record<string, IOHandler> }).ioHandlers ?? {}; return; }
    const root = app.getAppPath(); const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { nodebaseAppMain?: string };
    if (!pkg.nodebaseAppMain) return;
    const mod = createRequire(__filename)(path.resolve(root, pkg.nodebaseAppMain)) as { ioHandlers?: Record<string, IOHandler> };
    ioHandlers = mod.ioHandlers ?? {};
  } catch (e) { console.error("nodebase: could not load the app's main-process code:", e); }
}
ipcMain.on("nb:io", (_e, id: unknown, payload: unknown) => { if (typeof id !== "string") return; const h = Object.prototype.hasOwnProperty.call(ioHandlers, id) ? ioHandlers[id] : undefined; if (!h) return; try { h(payload); } catch (e) { console.error(`nodebase: IO handler ${id} failed:`, e); } });
app.whenReady().then(() => { loadAppMain(); createWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
