// A shelf of picture cards (pick one: a pose, a preset, a look) and a one-line "what to do here" note for an empty place, for panels
// that draw by hand (plain DOM). Cards have one fixed size and sit in ONE row that scrolls sideways, so picking, adding or renaming
// never moves anything else. Neutral: ids, names and pictures only.
import { createRoot } from "react-dom/client";
import { bi, useLang } from "./i18n";
import { ActionButton } from "./Controls";

/** One card. `name`: "日本語 / English" or one string. `picture`: an image URL (data: URL is fine) or a short text / emoji drawn large; `mark`: a small note in the corner (e.g. "★"). */
export interface ShelfItem { id: string; name: string; picture?: string; mark?: string; title?: string }
export interface DomShelfOptions { items: ShelfItem[]; selected?: string | null; testId?: string; ariaLabel?: string; onPick(id: string): void; onContext?(id: string, e: MouseEvent): void;
  /** Shown instead of the cards while there is none. */
  empty?: string;
  /** Tabs above the cards (kinds of card; one is chosen, like the catalogues of an asset shelf). The caller filters `items` for the
   *  chosen tab. The tab row has one fixed height and the tabs keep their places. */
  tabs?: { id: string; en: string; ja: string }[]; tab?: string; onTab?(id: string): void;
  /** Buttons at the right end of the tab row (e.g. a menu button); `onClick` gets the button, to open a menu under it. */
  /** Rows of cards (1 or 2; default 1). With 2, the cards read left to right, the first half above and the rest below, and the shelf still scrolls sideways only. */
  rows?: 1 | 2;
  actions?: { id: string; en: string; ja: string; title?: string; onClick(button: HTMLElement): void }[] }

const isUrl = (s: string) => /^(data:|blob:|https?:|\/|\.)/.test(s);
function Shelf({ o }: { o: DomShelfOptions }) {
  const lang = useLang(), tid = o.testId ?? "shelf", bar = !!(o.tabs?.length || o.actions?.length);
  return <>
    {bar && <div data-testid={`${tid}-bar`} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", boxSizing: "border-box", height: "calc(var(--nb-ctl-h) + var(--nb-space-1))", padding: "0 var(--nb-space-2)", minWidth: 0, overflow: "hidden" }}>
      <div role="tablist" aria-label={o.ariaLabel ?? "Shelf"} style={{ display: "flex", flex: "1 1 auto", minWidth: 0, overflow: "hidden" }}>
        {(o.tabs ?? []).map((t) => { const on = t.id === o.tab; return <button key={t.id} role="tab" type="button" aria-selected={on} data-testid={`${tid}-tab-${t.id}`} onClick={() => o.onTab?.(t.id)}
          style={{ boxSizing: "border-box", flex: "0 0 auto", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", border: "none", borderBottom: `calc(var(--nb-border-w) * 2) solid ${on ? "var(--nb-accent)" : "transparent"}`, background: "transparent", color: on ? "var(--nb-fg)" : "var(--nb-muted)", font: "inherit", fontSize: "var(--nb-font-small)", cursor: "pointer", whiteSpace: "nowrap" }}>
          {/* both weights are laid out, so choosing a tab never changes its width */}
          <span style={{ display: "inline-grid" }}><span style={{ gridArea: "1 / 1", fontWeight: 700, visibility: on ? "visible" : "hidden" }}>{lang === "ja" ? t.ja : t.en}</span><span aria-hidden="true" style={{ gridArea: "1 / 1", visibility: on ? "hidden" : "visible" }}>{lang === "ja" ? t.ja : t.en}</span></span></button>; })}
      </div>
      {(o.actions ?? []).map((a) => <span key={a.id} style={{ flex: "0 0 auto" }}><ActionButton testId={`${tid}-action-${a.id}`} title={a.title ? bi(a.title) : undefined} onClick={() => { const b = document.querySelector(`[data-testid="${tid}-action-${a.id}"]`); if (b) a.onClick(b as HTMLElement); }}>{lang === "ja" ? a.ja : a.en}</ActionButton></span>)}
    </div>}
    <ShelfCards o={o} />
  </>;
}
function ShelfCards({ o }: { o: DomShelfOptions }) {
  return <div data-testid={o.testId ?? "shelf"} role="listbox" aria-label={o.ariaLabel ?? "Shelf"} aria-orientation="horizontal" style={o.rows === 2 ? { display: "grid", gridTemplateRows: "repeat(2, calc(var(--nb-ctl-h) * 3.5))", gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(o.items.length / 2))}, calc(var(--nb-ctl-h) * 3.5))`, justifyContent: "start", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)", overflowX: "auto", overflowY: "hidden", boxSizing: "border-box", height: "calc(var(--nb-ctl-h) * 7 + var(--nb-space-2) * 3 + var(--nb-space-3))" } : { display: "flex", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)", overflowX: "auto", overflowY: "hidden", alignItems: "flex-start", boxSizing: "border-box", height: "calc(var(--nb-ctl-h) * 3.5 + var(--nb-space-2) * 2 + var(--nb-space-3))" }}>
    {o.items.length === 0 && o.empty && <EmptyNote text={o.empty} />}
    {o.items.map((it) => { const on = it.id === o.selected, name = bi(it.name);
      return <button key={it.id} role="option" aria-selected={on} data-testid={`${o.testId ?? "shelf"}-${it.id}`} title={it.title ? bi(it.title) : name} onClick={() => o.onPick(it.id)} onContextMenu={o.onContext ? (e) => { e.preventDefault(); o.onContext!(it.id, e.nativeEvent); } : undefined}
        style={{ position: "relative", flex: "0 0 auto", boxSizing: "border-box", width: "calc(var(--nb-ctl-h) * 3.5)", minWidth: "calc(var(--nb-ctl-h) * 3.5)", maxWidth: "calc(var(--nb-ctl-h) * 3.5)", height: "calc(var(--nb-ctl-h) * 3.5)", display: "grid", gridTemplateRows: "minmax(0,1fr) auto", gridTemplateColumns: "minmax(0,1fr)", gap: "var(--nb-space-1)", padding: "var(--nb-space-1)", color: "var(--nb-fg)", background: "var(--nb-bg)", border: `calc(var(--nb-border-w) * 2) solid ${on ? "var(--nb-accent)" : "var(--nb-line)"}`, borderRadius: "var(--nb-radius)", cursor: "pointer" }}>
        <span aria-hidden="true" style={{ display: "grid", placeItems: "center", minHeight: "calc(var(--nb-ctl-h) * 2)", overflow: "hidden", fontSize: "calc(var(--nb-ctl-h) * 1.3)", lineHeight: 1 }}>{it.picture && isUrl(it.picture) ? <img src={it.picture} alt="" draggable={false} style={{ maxWidth: "100%", maxHeight: "calc(var(--nb-ctl-h) * 2)", objectFit: "contain" }} /> : it.picture ?? ""}</span>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "center", fontSize: "var(--nb-font-small)" }}>{name}</span>
        {it.mark && <span aria-hidden="true" style={{ position: "absolute", top: "var(--nb-space-1)", right: "var(--nb-space-1)", fontSize: "var(--nb-font-small)", color: "var(--nb-accent)" }}>{it.mark}</span>}
      </button>; })}
  </div>;
}
function EmptyNote({ text, icon }: { text: string; icon?: string }) {
  useLang();
  return <div data-testid="empty-note" style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-muted)", fontSize: "var(--nb-font-body)" }}>{icon && <span aria-hidden="true">{icon}</span>}<span>{bi(text)}</span></div>;
}

export function domShelf(o: DomShelfOptions): { el: HTMLDivElement; update(patch: Partial<DomShelfOptions>): void; dispose(): void } {
  const el = document.createElement("div"); const root = createRoot(el); let cur = o;
  const draw = () => root.render(<Shelf o={cur} />); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}
/** One line that tells what to do in a place that is still empty ("日本語 / English"). */
export function domEmptyNote(o: { text: string; icon?: string }): { el: HTMLDivElement; update(patch: { text?: string; icon?: string }): void; dispose(): void } {
  const el = document.createElement("div"); const root = createRoot(el); let cur = o;
  const draw = () => root.render(<EmptyNote text={cur.text} icon={cur.icon} />); draw();
  return { el, update(p) { cur = { ...cur, ...p }; draw(); }, dispose() { queueMicrotask(() => root.unmount()); } };
}
