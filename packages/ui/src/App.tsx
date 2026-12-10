import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createHistory, createHost, type Graph, type Registry, type HostEvent, type JobFn } from "../../core/src";
import { clear, type Selection } from "../../ui-model/src";
import { NodeCanvas } from "./NodeCanvas";
import { Inspector } from "./Inspector";
import { TopBar } from "./TopBar";
import { AddNodeMenu } from "./AddNodeMenu";
import { openFromFile, replaceGraph, saveToFile } from "./fileio";
import { themes, type ThemeName } from "./theme";

export interface AppProps {
  graph: Graph; registry: Registry; jobs?: Record<string, JobFn>;
  engine?: { setParam(id: string, k: string, v: unknown): void; output(id: string, port: string): unknown };
  theme?: ThemeName;
}

/** Whole editor: top bar, node canvas, inspector, and the registered panels (slot "side"/"bottom"). */
export function App({ graph, registry, jobs = {}, engine, theme = "dark" }: AppProps) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  const [selection, setSelection] = useState<Selection>(clear());
  const [mode, setMode] = useState<"sim" | "device" | "both">("sim");
  const [rev, setRev] = useState(0);
  const history = useMemo(() => createHistory(graph), [graph, rev]);
  const host = useMemo(() => createHost(graph, engine ?? { setParam: () => {}, output: () => undefined }, jobs), [graph, engine, jobs]);
  useEffect(() => host.api.on((e: HostEvent) => { if (e.type === "mode") setMode(e.mode); }), [host]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) history.redo(); else history.undo(); force(); }
      if (e.key === "Delete" || e.key === "Backspace") { for (const id of selection) history.removeNode(id); setSelection(clear()); force(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [history, selection]);
  const [addAt, setAddAt] = useState<{ world: { x: number; y: number }; screen: { x: number; y: number } } | null>(null);
  const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => { const ro = new ResizeObserver(() => { const r = box.current!.getBoundingClientRect(); setSize({ w: r.width, h: r.height }); }); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const sideRefs = useRef(new Map<string, HTMLDivElement>());
  useEffect(() => {
    const disposers: (() => void)[] = [];
    for (const p of registry.panels.values()) { const el = sideRefs.current.get(p.id); if (el) disposers.push(p.mount(el, host.api)); }
    return () => disposers.forEach((d) => d());
  }, [registry, host]);
  const panels = [...registry.panels.values()];
  const style = Object.entries(themes[theme]).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  return (
    <div style={{ ...style, display: "flex", flexDirection: "column", height: "100vh", background: "var(--nb-bg)", color: "var(--nb-fg)", fontFamily: "system-ui, sans-serif" } as React.CSSProperties}>
      <TopBar host={host} mode={mode} onSave={() => void saveToFile(graph)} onOpen={async () => { const g = await openFromFile(); if (g) { replaceGraph(graph, g); setSelection(clear()); setRev((n) => n + 1); } }} />
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <div ref={box} style={{ flex: 1, minWidth: 0, position: "relative" }}>
          <NodeCanvas graph={graph} registry={registry} history={history} selection={selection} onSelection={setSelection} onChange={force} width={size.w} height={size.h} onAddRequest={(world, screen) => setAddAt({ world, screen })} />
          {addAt && <AddNodeMenu graph={graph} registry={registry} history={history} at={addAt.world} screen={addAt.screen} onClose={() => setAddAt(null)} onChange={force} />}
        </div>
        <div style={{ width: 320, borderLeft: "1px solid var(--nb-line)", overflow: "auto", background: "var(--nb-panel)" }}>
          <Inspector graph={graph} registry={registry} history={history} selectedId={[...selection][0]} onChange={force} />
          {panels.filter((p) => p.slot === "side").map((p) => <div key={p.id}><div style={{ padding: "8px 12px", fontWeight: 700, borderTop: "1px solid var(--nb-line)" }}>{p.title}</div><div ref={(el) => { if (el) sideRefs.current.set(p.id, el); }} /></div>)}
        </div>
      </div>
    </div>
  );
}
