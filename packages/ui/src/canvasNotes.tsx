// Canvas helpers for the two "explain the graph" nodes every app gets from the base: Frame (a labelled, coloured box that carries the nodes inside it and can nest)
// and Note (a written explanation with a little Markdown, foldable). Neutral: no app names. Their data lives in ordinary node params (std.frame / std.note),
// so saving, loading and Undo / Redo are the graph's own.
// キャンバスの「処理を説明する」2 つのノード: Frame（色つきの枠。中のノードを一緒に動かす。入れ子可）と Note（最小限の Markdown で書く説明。たためる）。
import { memo, useState, type ReactNode } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { getLang, tr, useLang } from "./i18n";
import { familyPalette } from "./theme";

export const BOX_COLORS = familyPalette;
export const colorOf = (i: unknown): string => BOX_COLORS[((Math.round(Number(i)) || 0) % BOX_COLORS.length + BOX_COLORS.length) % BOX_COLORS.length];
export const COLOR_NAMES: { ja: string; en: string }[] = [{ ja: "緑", en: "Green" }, { ja: "青", en: "Blue" }, { ja: "黄", en: "Amber" }, { ja: "紫", en: "Purple" }, { ja: "赤", en: "Red" }, { ja: "灰", en: "Gray" }, { ja: "桃", en: "Pink" }, { ja: "青緑", en: "Teal" }];
export const TITLE_H = 26;

export interface Box { id: string; x: number; y: number; w: number; h: number; frame: boolean }
/** The ids a frame carries: every other box whose centre is inside it (frames at least as big are not carried, so nesting is by size). */
export function containedIds(f: Box, all: Box[]): string[] {
  const out: string[] = [];
  for (const b of all) { if (b.id === f.id) continue; if (b.frame && b.w * b.h >= f.w * f.h) continue; const cx = b.x + b.w / 2, cy = b.y + b.h / 2; if (cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h) out.push(b.id); }
  return out;
}
/** Frames behind big, small frames in front, all behind the nodes. */
export const frameZ = (w: number, h: number): number => -1000 + Math.min(900, Math.round(2e7 / Math.max(1, w * h)));

export type SetParams = (id: string, patch: Record<string, unknown>) => void;
export interface FrameData extends Record<string, unknown> { label: string; color: number; onSet: SetParams; onMenu(e: React.MouseEvent, id: string): void }
export interface NoteData extends Record<string, unknown> { title: string; text: string; textEn: string; collapsed: boolean; color: number; onSet: SetParams; onMenu(e: React.MouseEvent, id: string): void }

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter((x) => x !== "").map((p, i) => p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith("`") && p.endsWith("`") && p.length > 2 ? <code key={i} style={{ fontFamily: "var(--nb-mono, monospace)", background: "var(--nb-panel)", padding: "0 0.25em", borderRadius: "var(--nb-radius-sm)" }}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>);
}
/** Minimal Markdown: # / ## headings, "- " lists, **bold**, `code`, blank line = paragraph break. Everything else is plain text (never HTML). */
export function MdLite({ text }: { text: string }) {
  const out: ReactNode[] = []; let list: ReactNode[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={"u" + out.length} style={{ margin: "0 0 var(--nb-space-1)", paddingLeft: "1.2em" }}>{list}</ul>); list = []; } };
  text.split("\n").forEach((raw, i) => {
    const l = raw.trimEnd(); const li = /^\s*[-*]\s+(.*)$/.exec(l);
    if (li) { list.push(<li key={i}>{inline(li[1])}</li>); return; } flush();
    if (/^##\s+/.test(l)) out.push(<div key={i} style={{ fontWeight: 600, margin: "var(--nb-space-1) 0 0" }}>{inline(l.replace(/^##\s+/, ""))}</div>);
    else if (/^#\s+/.test(l)) out.push(<div key={i} style={{ fontWeight: 700, fontSize: "var(--nb-font-section)", margin: "var(--nb-space-1) 0 0" }}>{inline(l.replace(/^#\s+/, ""))}</div>);
    else if (l.trim() === "") out.push(<div key={i} style={{ height: "var(--nb-space-2)" }} />);
    else out.push(<div key={i}>{inline(l)}</div>);
  }); flush();
  return <>{out}</>;
}

/** Inline text edit: Enter or leaving commits, Esc cancels. `multi`: Enter adds a line, Ctrl/⌘+Enter commits. */
function InlineEdit({ value, multi, onDone }: { value: string; multi?: boolean; onDone(v: string | null): void }) {
  const common = { autoFocus: true, defaultValue: value, className: "nodrag nowheel nopan", "aria-label": tr("書き換える", "Edit"),
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.currentTarget.select(),
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => onDone(e.currentTarget.value),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => { e.stopPropagation(); if (e.key === "Escape") onDone(null); else if (e.key === "Enter" && (!multi || e.metaKey || e.ctrlKey)) { e.preventDefault(); onDone(e.currentTarget.value); } } };
  const st = { boxSizing: "border-box" as const, width: "100%", font: "inherit", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-accent)", borderRadius: "var(--nb-radius-sm)" };
  return multi ? <textarea {...common} data-testid="note-edit" style={{ ...st, height: "100%", resize: "none" }} /> : <input {...common} data-testid="frame-edit" style={{ ...st, height: "calc(100% - var(--nb-space-1))" }} />;
}

/** Frame: a labelled coloured box drawn behind nodes. Drag it by the label bar (the nodes inside come along; hold Alt to move only the box), double-click the label to rename, right-click for colour / fit. */
export const FrameBox = memo(function FrameBox({ id, data, selected }: NodeProps) {
  useLang(); const d = data as FrameData; const [edit, setEdit] = useState(false); const c = colorOf(d.color);
  return <div className="nb-userframe" data-node={id} data-testid="frame-box" style={{ width: "100%", height: "100%", border: `calc(var(--nb-border-w) * 2) ${selected ? "solid" : "dashed"} ${selected ? "var(--nb-accent)" : c}`, borderRadius: "var(--nb-radius-lg)", background: `color-mix(in srgb, ${c} 10%, transparent)`, boxSizing: "border-box", pointerEvents: "none" }}>
    <NodeResizer isVisible={!!selected} minWidth={120} minHeight={80} onResizeEnd={(_, s) => d.onSet(id, { width: Math.round(s.width), height: Math.round(s.height) })} />
    <div data-testid="frame-title" onDoubleClick={() => setEdit(true)} onContextMenu={(e) => d.onMenu(e, id)} title={tr("ドラッグで移動（中のノードも一緒）・Alt で枠だけ・ダブルクリックで名前・右クリックで色", "Drag to move (the nodes inside come along; Alt = box only) · double-click to rename · right-click for colour")}
      style={{ position: "absolute", left: 0, top: 0, right: 0, height: TITLE_H, lineHeight: `${TITLE_H}px`, padding: "0 var(--nb-space-3)", boxSizing: "border-box", fontSize: "var(--nb-font-body)", fontWeight: 600, color: c, background: `color-mix(in srgb, ${c} 18%, transparent)`, borderRadius: "var(--nb-radius-lg) var(--nb-radius-lg) 0 0", cursor: "grab", pointerEvents: "all", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
      {edit ? <InlineEdit value={d.label} onDone={(v) => { setEdit(false); if (v !== null && v.trim() !== "" && v !== d.label) d.onSet(id, { label: v.trim() }); }} /> : d.label}</div></div>;
});

/** Note: a written explanation (what this node or this group of nodes does). Title bar: ▾ / ▸ folds it; double-click the title or the text to edit; the text is Markdown-lite and kept per language (ja / en). */
export const NoteBox = memo(function NoteBox({ id, data, selected }: NodeProps) {
  useLang(); const d = data as NoteData; const [edit, setEdit] = useState<"" | "title" | "text">(""); const c = colorOf(d.color); const ja = getLang() !== "en";
  const shown = ja ? (d.text || d.textEn) : (d.textEn || d.text); const key = ja ? "text" : "textEn";
  return <div className="nb-note" data-node={id} data-testid="note-box" data-collapsed={d.collapsed ? "1" : undefined} style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", boxSizing: "border-box", background: "var(--nb-node)", color: "var(--nb-fg)", border: `${selected ? 3 : 1.5}px solid ${selected ? "var(--nb-accent)" : "var(--nb-node-line)"}`, borderRadius: "var(--nb-radius-lg)", overflow: "hidden" }}>
    <NodeResizer isVisible={!!selected && !d.collapsed} minWidth={140} minHeight={70} onResizeEnd={(_, s) => d.onSet(id, { width: Math.round(s.width), height: Math.round(s.height) })} />
    <div onContextMenu={(e) => d.onMenu(e, id)} style={{ flex: "0 0 auto", height: TITLE_H - 2, display: "flex", alignItems: "center", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", background: c, color: "var(--nb-on-band)", fontWeight: 600, cursor: "grab" }}>
      <button type="button" className="nodrag" data-testid="note-fold" aria-expanded={!d.collapsed} aria-label={d.collapsed ? tr("開く", "Open") : tr("たたむ", "Fold")} title={d.collapsed ? tr("開く", "Open") : tr("たたむ", "Fold")} onClick={() => d.onSet(id, { collapsed: !d.collapsed })}
        style={{ all: "unset", cursor: "pointer", width: "1.4em", textAlign: "center", flex: "0 0 auto" }}>{d.collapsed ? "▸" : "▾"}</button>
      <div data-testid="note-title" onDoubleClick={() => setEdit("title")} style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", height: "100%", display: "flex", alignItems: "center" }}>
        {edit === "title" ? <InlineEdit value={d.title} onDone={(v) => { setEdit(""); if (v !== null && v !== d.title) d.onSet(id, { title: v }); }} /> : d.title}</div></div>
    {!d.collapsed && <div data-testid="note-body" className="nowheel" onDoubleClick={() => setEdit("text")} style={{ flex: 1, minHeight: 0, padding: "var(--nb-space-2)", overflow: "auto", fontSize: "var(--nb-font-body)", lineHeight: 1.45, cursor: edit === "text" ? "text" : "default" }}>
      {edit === "text" ? <InlineEdit multi value={shown} onDone={(v) => { setEdit(""); if (v !== null && v !== shown) d.onSet(id, { [key]: v }); }} /> : shown ? <MdLite text={shown} /> : <span style={{ color: "var(--nb-muted)" }}>{tr("ダブルクリックで説明を書く（**太字**・`コード`・- 箇条書き・# 見出し）", "Double-click to write (**bold**, `code`, - list, # heading)")}</span>}</div>}
  </div>;
});
