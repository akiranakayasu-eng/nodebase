// UI language: English by default, Japanese by switch. The choice is kept in localStorage.
// UI の言語: 既定は英語、切り替えで日本語。選んだ言語は localStorage に残す。
// Strings in the code are written "日本語 / English" (one string, both parts). `bi()` picks one part; `translateDom()` does it for text/attributes that
// plugins or ui-core draw. Lang "both" (undocumented, for automated checks) keeps the pair as written.
import { useSyncExternalStore } from "react";

export type Lang = "en" | "ja" | "both";
const KEY = "nodebase-lang";
const read = (): Lang => { try { const v = localStorage.getItem(KEY); return v === "ja" || v === "both" ? v : "en"; } catch { return "en"; } };
let lang: Lang = read();
const subs = new Set<() => void>();
const mark = () => { if (typeof document !== "undefined") { document.documentElement.dataset.nbLang = lang; document.documentElement.dataset.uwLang = lang; /* ui-core reads data-uw-lang (en | ja | both) */ document.documentElement.lang = lang === "ja" ? "ja" : "en"; } };
mark();
export const getLang = (): Lang => lang;
export function setLang(l: Lang): void { lang = l; try { localStorage.setItem(KEY, l); } catch { /* private mode */ } mark(); translateDom(document.body); subs.forEach((f) => f()); }
/** Re-render a component when the language changes. */
export const useLang = (): Lang => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getLang);

const CJK = /[぀-ヿ㐀-鿿]/;
/** "日本語 / English" → the part for the current language. Other strings are returned as they are. */
export function bi(s: string, l: Lang = lang): string {
  if (l === "both") return s;
  const i = s.lastIndexOf(" / "); if (i < 0) return s;
  const ja = s.slice(0, i), en = s.slice(i + 3);
  if (!CJK.test(ja) || CJK.test(en)) return s;
  return l === "ja" ? ja : en;
}
/** Two parts given separately. */
export const tr = (ja: string, en: string): string => (lang === "ja" ? ja : lang === "en" ? en : `${ja} / ${en}`);

// ---- DOM translation: covers text and title / aria-label / placeholder drawn by plugins and ui-core ----
const ATTRS = ["title", "aria-label", "placeholder"] as const;
const textSrc = new WeakMap<Node, { src: string; out: string }>();
const attrSrc = new WeakMap<Element, Record<string, { src: string; out: string }>>();
function fixText(n: Node) {
  const cur = n.nodeValue ?? ""; const rec = textSrc.get(n);
  const src = rec && rec.out === cur ? rec.src : cur; const out = bi(src);
  if (out !== cur) n.nodeValue = out; textSrc.set(n, { src, out });
}
function fixAttrs(el: Element) {
  let rec = attrSrc.get(el);
  for (const a of ATTRS) {
    const cur = el.getAttribute(a); if (cur == null) continue;
    const r = rec?.[a]; const src = r && r.out === cur ? r.src : cur; const out = bi(src);
    if (out !== cur) el.setAttribute(a, out);
    if (!rec) { rec = {}; attrSrc.set(el, rec); } rec[a] = { src, out };
  }
}
export function translateDom(root: Node): void {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element; if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;
  fixAttrs(el);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) { if (n.parentElement?.tagName !== "STYLE" && n.parentElement?.tagName !== "SCRIPT") fixText(n); } else fixAttrs(n as Element); }
}
let observer: MutationObserver | null = null;
/** Keep everything under `root` in the current language, also what is added or changed later. Call once. */
export function startDomTranslation(root: HTMLElement = document.body): void {
  if (observer || typeof MutationObserver === "undefined") return;
  translateDom(root);
  observer = new MutationObserver((ms) => {
    observer!.disconnect();
    for (const m of ms) {
      if (m.type === "characterData") fixText(m.target);
      else if (m.type === "attributes") fixAttrs(m.target as Element);
      else m.addedNodes.forEach((n) => translateDom(n));
    }
    observer!.observe(root, OPTS);
  });
  observer.observe(root, OPTS);
}
const OPTS: MutationObserverInit = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] };
