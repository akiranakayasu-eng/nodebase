import { contextBridge, ipcRenderer, webUtils } from "electron";
ipcRenderer.on("nb:prefs", () => { window.dispatchEvent(new Event("nodebase:preferences")); }); // OS menu → Preferences pop-up
contextBridge.exposeInMainWorld("nodebaseFile", {
  save: (text: string): Promise<boolean> => ipcRenderer.invoke("nb:save", text),
  open: (): Promise<string | null> => ipcRenderer.invoke("nb:open"),
  saveDoc: (text: string, o: { path?: string; saveAs?: boolean }): Promise<{ path: string } | null> => ipcRenderer.invoke("nb:save-doc", text, o),
  openDoc: (): Promise<{ text: string; path: string } | null> => ipcRenderer.invoke("nb:open-doc"),
  /** The path of a file the user dropped on the window (the sandboxed page has no File.path any more). */
  pathOf: (f: File): string => webUtils.getPathForFile(f),
  openPath: (p: string): Promise<string | null> => ipcRenderer.invoke("nb:open-path", p),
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
// Window close / quit guard and autosave. The renderer answers "is anything unsaved / live?" and main decides what to ask; autosave is one file in the user-data folder.
contextBridge.exposeInMainWorld("nodebaseApp", {
  onQueryClose: (cb: () => { unsaved: boolean; live: boolean }): void => { ipcRenderer.on("nb:query-close", () => { let s = { unsaved: false, live: false }; try { s = cb(); } catch { /* close anyway */ } ipcRenderer.send("nb:close-state", s); }); },
  autosave: (text: string): Promise<boolean> => ipcRenderer.invoke("nb:autosave", text),
  readAutosave: (): Promise<{ text: string; at: number } | null> => ipcRenderer.invoke("nb:autosave-read"),
  clearAutosave: (): Promise<void> => ipcRenderer.invoke("nb:autosave-clear"),
  askRestore: (at: number): Promise<boolean> => ipcRenderer.invoke("nb:autosave-ask", at),
});
// Commands in the OS menu bar: the renderer sends the menu model (id, menu, label, accelerator, enabled, checked); a click comes back as the command id.
contextBridge.exposeInMainWorld("nodebaseMenu", {
  set: (model: unknown): void => ipcRenderer.send("nb:menu-model", model),
  onRun: (cb: (id: string) => void): void => { ipcRenderer.on("nb:menu-run", (_e, id: unknown) => { if (typeof id === "string") cb(id); }); },
});
// LLM assistant bridge: the key stays in the main process (OS keychain); the page can only set, clear, ask whether one exists, and send a request.
contextBridge.exposeInMainWorld("nodebaseAssistant", {
  send: (req: unknown): Promise<unknown> => ipcRenderer.invoke("nb:assist-send", req),
  hasKey: (): Promise<boolean> => ipcRenderer.invoke("nb:assist-has"),
  setKey: (k: string): Promise<void> => ipcRenderer.invoke("nb:assist-set", k),
  clearKey: (): Promise<void> => ipcRenderer.invoke("nb:assist-clear"),
});
