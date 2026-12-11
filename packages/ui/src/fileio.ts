import { loadGraph, saveGraph, type Graph } from "../../core/src";

interface FileApi { save(text: string): Promise<boolean>; open(): Promise<string | null> }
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
