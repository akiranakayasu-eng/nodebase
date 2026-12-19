// The three kinds of small control, told apart at a glance (rule BTN2, Akira 2026-12-14). DOM only; no app knowledge.
//  - action button: raised; does something once when pressed.
//  - toggle button: on / off. Flat when off; accent fill and a lit dot when on (aria-pressed).
//  - choice button: one of three or more. Raised, shows the current choice and a ▾ tab.
//    a click (or Alt+↓) opens the list to pick from; a click never switches the value by itself. ↑/↓ on the focused button step.
// Every control carries data-kind="action" | "toggle" | "choice" so tests and assistive tech can tell them apart.
// 日本語: 操作部品は 3 種を見た目で分ける。ボタン（浮いた見た目・1 回動作）／切り替え（入で強調色の塗りとランプ）／
// 選択式（3 種以上。▾つき。クリックか Alt+↓ で一覧が開いて選ぶ。クリックだけで値は切り替わらない）。素の <button> を新しく作らず、これを使う。
import { langOf, pick } from './lang.js';

/** Index after stepping `dir` (+1 / -1) through `options` ([{ value, label }]) from `value`, wrapping at both ends. */
export function nextChoice(options, value, dir = 1) {
  if (!options.length) return -1;
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (i + dir + options.length) % options.length;
}

function make(opts, kind, cls) {
  const doc = opts.doc || globalThis.document;
  const b = doc.createElement('button');
  b.type = 'button'; b.className = `uw-ctl ${cls}`; b.dataset.kind = kind;
  if (opts.testId) b.dataset.testid = opts.testId;
  if (opts.title) { b.title = opts.title; }
  if (opts.disabled) b.disabled = true;
  return { doc, b };
}

/** createActionButton({ label, onClick, title?, disabled?, testId?, doc? }) -> <button> */
export function createActionButton(opts) {
  const { b } = make(opts, 'action', 'uw-ctl-action');
  b.textContent = opts.label; b.onclick = () => { if (!b.disabled) opts.onClick(); };
  return b;
}

/** createToggleButton({ label, on?, onToggle(on), ... }) -> <button> with setOn(on) */
export function createToggleButton(opts) {
  const { doc, b } = make(opts, 'toggle', 'uw-ctl-toggle');
  const dot = doc.createElement('span'); dot.className = 'uw-ctl-dot'; dot.setAttribute('aria-hidden', 'true');
  const text = doc.createElement('span'); text.textContent = opts.label;
  b.append(dot, text);
  let on = Boolean(opts.on);
  const show = () => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('uw-ctl-on', on); };
  b.setOn = (v) => { on = Boolean(v); show(); };
  b.onclick = () => { if (b.disabled) return; on = !on; show(); opts.onToggle(on); };
  show();
  return b;
}

/**
 * createChoiceButton({ value, options: [{ value, label }], onChange(value), root?, ... }) -> <span> wrapper holding the button
 * (wrapper.button) and, while open, the list. wrapper.setValue(v) updates the shown choice; wrapper.open() / close().
 */
export function createChoiceButton(opts) {
  const { doc, b } = make(opts, 'choice', 'uw-ctl-choice');
  const lang = langOf(opts.root || doc.documentElement);
  const wrap = doc.createElement('span'); wrap.className = 'uw-ctl-wrap';
  const label = doc.createElement('span');
  const caret = doc.createElement('span'); caret.className = 'uw-ctl-caret'; caret.textContent = '▾'; caret.setAttribute('aria-hidden', 'true');
  b.append(label, caret);
  b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
  const hint = pick(lang, 'クリックで一覧を開いて選ぶ', 'click to open the list and pick');
  b.title = opts.title ? `${opts.title} — ${hint}` : hint;
  let value = opts.value, list = null;
  const options = () => opts.options;
  const show = () => { const o = options().find((x) => x.value === value); label.textContent = o ? o.label : ''; label.className = 'uw-ctl-label'; label.dataset.widest = options().reduce((m, x) => (String(x.label).length > m.length ? String(x.label) : m), ''); b.dataset.value = String(value); }; // the widest label is reserved (rule STAB1): the button never changes width when the value changes
  const set = (v) => { if (v === value) return; value = v; show(); opts.onChange(v); };
  function close() {
    if (!list) return;
    list.remove(); list = null; b.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('pointerdown', outside, true); doc.removeEventListener('keydown', esc, true);
  }
  const outside = (e) => { if (!wrap.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === 'Escape') { close(); b.focus(); } };
  function open() {
    if (list || b.disabled) return;
    list = doc.createElement('div'); list.className = 'uw-ctl-list'; list.setAttribute('role', 'listbox');
    if (opts.testId) list.dataset.testid = `${opts.testId}-list`;
    for (const o of options()) {
      const it = doc.createElement('button'); it.type = 'button'; it.className = 'uw-ctl-opt'; it.setAttribute('role', 'option');
      it.setAttribute('aria-selected', String(o.value === value)); it.dataset.value = String(o.value);
      const t = doc.createElement('span'); t.textContent = o.label;
      it.append(t);
      if (o.value === value) { const tick = doc.createElement('span'); tick.className = 'uw-ctl-tick'; tick.textContent = '✓'; it.append(tick); } // only the chosen row carries the tick, after the label: no empty column on every row
      it.onclick = () => { close(); set(o.value); b.focus(); };
      it.onkeydown = (e) => {
        const items = [...list.querySelectorAll('.uw-ctl-opt')]; const i = items.indexOf(it);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      };
      list.append(it);
    }
    wrap.append(list); b.setAttribute('aria-expanded', 'true');
    doc.addEventListener('pointerdown', outside, true); doc.addEventListener('keydown', esc, true);
    (list.querySelector('[aria-selected="true"]') || list.firstChild)?.focus();
  }
  b.onclick = () => { if (list) close(); else open(); };
  b.onkeydown = (e) => {
    if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); open(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const i = nextChoice(options(), value, e.key === 'ArrowDown' ? 1 : -1); if (i >= 0) set(options()[i].value);
    }
  };
  wrap.button = b; wrap.setValue = (v) => { value = v; show(); }; wrap.open = open; wrap.close = close;
  wrap.append(b); show();
  return wrap;
}
