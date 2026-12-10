import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld("nodebaseFile", {
  save: (text: string): Promise<boolean> => ipcRenderer.invoke("nb:save", text),
  open: (): Promise<string | null> => ipcRenderer.invoke("nb:open"),
});
