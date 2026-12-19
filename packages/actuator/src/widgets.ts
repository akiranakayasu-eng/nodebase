// パネルが使う基盤の DOM 部品（ボタン・サイズ通知）。この package は React の ui を直接 import しない（型検査の範囲を保つため）。
// アプリが起動時に `setDomWidgets(...)` で基盤の domActionButton / domToggleButton / onPanelResize を渡す。未設定のときは素の要素で代用する（試験用）。
// The base's DOM parts for panels. This package does not import the React ui directly (it keeps the type-check scope); the app hands them over with `setDomWidgets(...)` at start-up. Plain elements stand in when unset (tests).
export interface DomWidget<T> { el: unknown; update(patch: Partial<T>): void; dispose(): void }
export interface ActionOpts { label: string; title?: string; testId?: string; onClick(): void }
export interface ToggleOpts { label: string; title?: string; testId?: string; on: boolean; onToggle(): void }
export interface DomWidgets {
  domActionButton(o: ActionOpts): DomWidget<ActionOpts>;
  domToggleButton(o: ToggleOpts): DomWidget<ToggleOpts>;
  onPanelResize(el: unknown, cb: (w: number, h: number) => void): () => void;
}
type Doc = { createElement(tag: string): { textContent: string | null; onclick: (() => void) | null; style: Record<string, string> } };
const plain = (): DomWidgets => {
  const doc = (globalThis as unknown as { document?: Doc }).document;
  const mk = <T extends { label: string; on?: boolean }>(o: T, click: () => void): DomWidget<T> => {
    const el = doc?.createElement("button") ?? { textContent: "", onclick: null, style: {} }; let cur = o; const draw = () => { el.textContent = (cur.on ? "■ " : "") + cur.label; }; el.onclick = click; draw();
    return { el, update: (p) => { cur = { ...cur, ...p }; draw(); }, dispose() {} };
  };
  return {
    domActionButton: (o) => mk(o, o.onClick),
    domToggleButton: (o) => mk(o, o.onToggle),
    onPanelResize: (_el, cb) => { cb(0, 0); return () => {}; },
  };
};
let current: DomWidgets | null = null;
export const setDomWidgets = (w: DomWidgets): void => { current = w; };
export const domWidgets = (): DomWidgets => (current ??= plain());
