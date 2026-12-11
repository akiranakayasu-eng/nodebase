import { app, BrowserWindow, dialog, ipcMain, nativeTheme } from "electron";
import path from "node:path";
import fs from "node:fs/promises";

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
app.whenReady().then(() => { createWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
