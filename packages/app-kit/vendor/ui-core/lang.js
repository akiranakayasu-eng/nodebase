// Language of ui-web's own texts. English is the default. Set data-uw-lang="en" | "ja" | "both" on any ancestor of the layout
// (createRenderer also sets it on its root through setLang). The CSS hides the other language's spans; texts that cannot hold
// spans (tooltips, aria-labels, <option>) are picked here. "both" shows "日本語 / English".
export const LANGS = ['en', 'ja', 'both'];
export function langOf(node) {
  const v = node?.closest?.('[data-uw-lang]')?.getAttribute('data-uw-lang');
  return LANGS.includes(v) ? v : 'en';
}
export function pick(lang, ja, en) { return lang === 'ja' ? ja : lang === 'both' ? `${ja} / ${en}` : en; }
