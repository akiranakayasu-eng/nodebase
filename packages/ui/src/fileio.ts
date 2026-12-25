import { loadGraph, saveGraph, type Graph } from "../../core/src";

interface FileApi {
  save(text: string): Promise<boolean>; open(): Promise<string | null>;
  /** Newer shells: remember the path. `saveDoc` writes to `path` (or asks where when there is none or `saveAs`); `openDoc` asks which file; `openPath` reads a known path (Open Recent). */
  saveDoc?(text: string, o: { path?: string; saveAs?: boolean }): Promise<{ path: string } | null>;
  openDoc?(): Promise<{ text: string; path: string } | null>;
  openPath?(path: string): Promise<string | null>;
}
const api = () => (globalThis as unknown as { nodebaseFile?: FileApi }).nodebaseFile;

/** Replace the contents of `graph` in place (the editor holds a reference to it). */
export function replaceGraph(graph: Graph, next: Graph) { delete graph.app; Object.assign(graph, next); }

export async function saveToFile(graph: Graph): Promise<boolean> {
  const text = saveGraph(graph);
  const a = api(); if (a) return a.save(text);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const el = document.createElement("a"); el.href = url; el.download = "graph.nodebase.json"; el.click(); URL.revokeObjectURL(url); return true;
}

export async function openFromFile(): Promise<Graph | null> {
  const a = api();
  const text = a ? await a.open() : await new Promise<string | null>((resolve) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".json";
    i.onchange = async () => resolve(i.files?.[0] ? await i.files[0].text() : null); i.click();
  });
  return text ? loadGraph(text) : null;
}

/** Where a document lives: its path when the shell can tell (a desktop shell), else only a name. */
export interface DocFile { path?: string; name: string }
export const baseName = (p: string): string => p.split(/[\\/]/).pop() ?? p;
/** Save with a remembered path. `saveAs` always asks where. Returns where it went, or null when cancelled / failed. Without a newer shell it falls back to the plain save (no path). */
export async function saveDocument(graph: Graph, o: { path?: string; saveAs?: boolean } = {}): Promise<DocFile | null> {
  const a = api(); const text = saveGraph(graph);
  if (a?.saveDoc) { const r = await a.saveDoc(text, o); return r ? { path: r.path, name: baseName(r.path) } : null; }
  return (await saveToFile(graph)) ? { name: "graph.nodebase.json" } : null;
}
/** Open (asks which file, or reads `path` for Open Recent). Returns the graph and where it came from, or null when cancelled. Throws when the file cannot be read. */
export async function openDocument(path?: string): Promise<{ graph: Graph; file: DocFile } | null> {
  const a = api();
  if (path) { if (!a?.openPath) return null; const t = await a.openPath(path); return t ? { graph: loadGraph(t), file: { path, name: baseName(path) } } : null; }
  if (a?.openDoc) { const r = await a.openDoc(); return r ? { graph: loadGraph(r.text), file: { path: r.path, name: baseName(r.path) } } : null; }
  const g = await openFromFile(); return g ? { graph: g, file: { name: "graph.nodebase.json" } } : null;
}
/** True when this shell can read a path again (so Open Recent can work). */
export const canOpenPath = (): boolean => !!api()?.openPath;
