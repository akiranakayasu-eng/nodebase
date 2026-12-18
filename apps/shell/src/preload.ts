import { contextBridge, ipcRenderer } from "electron";
ipcRenderer.on("nb:prefs", () => { window.dispatchEvent(new Event("nodebase:preferences")); }); // OS menu → Preferences pop-up
contextBridge.exposeInMainWorld("nodebaseFile", {
  save: (text: string): Promise<boolean> => ipcRenderer.invoke("nb:save", text),
  open: (): Promise<string | null> => ipcRenderer.invoke("nb:open"),
});
contextBridge.exposeInMainWorld("nodebaseWindow", {
  setTheme: (theme: string): void => ipcRenderer.send("nb:theme", theme),
  setBuild: (b: { rev: string; core: string }): void => ipcRenderer.send("nb:build", b),
});
// Output adapters: the renderer sends a payload to the app's handler in this process. The base does not know what the adapter does.
contextBridge.exposeInMainWorld("nodebaseIO", {
  send: (adapterId: string, payload: unknown): void => ipcRenderer.send("nb:io", adapterId, payload),
  /** Payloads the app's main process pushes with `push(adapterId, payload)`. Returns a function that stops listening. */
  on: (adapterId: string, cb: (payload: unknown) => void): (() => void) => {
    const h = (_e: unknown, id: unknown, payload: unknown): void => { if (id === adapterId) cb(payload); };
    ipcRenderer.on("nb:io-in", h); return () => { ipcRenderer.removeListener("nb:io-in", h); };
  },
});
