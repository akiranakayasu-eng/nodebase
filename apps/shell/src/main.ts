import { app, BrowserWindow } from "electron";
import path from "node:path";

function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 800, title: "nodebase", webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  void win.loadFile(path.join(__dirname, "renderer", "index.html"));
}
app.whenReady().then(() => { createWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
