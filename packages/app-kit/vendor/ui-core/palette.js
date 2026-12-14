import { langOf, pick } from './lang.js';
// Command palette: a search box over a list of commands (type, ↑↓, Enter, Esc). App-neutral: the host supplies the commands.
// createCommandPalette({ doc, commands, keys? }) -> { open(), close(), destroy() }
//   commands(): [{ id, label, hint?, keys?, disabled? , run() }] — called each time the palette opens, so availability is current.
//   keys (default true): Ctrl/Cmd+Shift+P, Ctrl/Cmd+K, Ctrl/Cmd+P and F3 open it.

/** Rank commands for a query. Every space-separated term must appear (case-insensitive) in label, id or hint; earlier matches first. Pure. */
export function searchCommands(list, query) {
  const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return list.slice();
  const scored = [];
  list.forEach((c, i) => {
    const hay = `${c.label} ${c.id} ${c.hint || ''} ${c.keys || ''}`.toLowerCase();
    let score = 0;
    for (const t of terms) {
      const at = hay.indexOf(t);
      if (at < 0) return;
      score += at + (c.label.toLowerCase().startsWith(t) ? -100 : 0);
    }
    scored.push([score, i, c]);
  });
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}

export function createCommandPalette({ doc, commands, keys = true, placeholder }) {
  const lg = () => langOf(doc.documentElement);
  const ph = () => placeholder ?? pick(lg(), 'コマンドを検索…', 'Search commands…');
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let back = null, prevFocus = null;
  function close() {
    if (!back) return;
    back.remove(); back = null;
    prevFocus?.focus?.();
  }
  function open() {
    if (back) return;
    prevFocus = doc.activeElement;
    const all = commands();
    let shown = all, sel = 0;
    back = el('div', 'uw-palette-back');
    const box = el('div', 'uw-palette'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Command palette');
    const input = el('input', 'uw-palette-input'); input.type = 'text'; input.placeholder = ph(); input.setAttribute('aria-label', ph());
    const list = el('ul', 'uw-palette-list'); list.setAttribute('role', 'listbox');
    const run = (c) => { if (!c || c.disabled) return; close(); c.run(); };
    const paint = () => {
      list.textContent = '';
      if (!shown.length) { list.append(el('li', 'uw-palette-empty', pick(lg(), '見つかりません', 'No match'))); return; }
      shown.forEach((c, i) => {
        const li = el('li', 'uw-palette-item'); li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === sel)); if (c.disabled) li.setAttribute('aria-disabled', 'true');
        li.append(el('span', 'uw-palette-label', c.label), el('span', 'uw-palette-hint', c.hint || ''));
        if (c.keys) li.append(el('kbd', 'uw-palette-keys', c.keys));
        li.onclick = () => run(c);
        list.append(li);
      });
      list.children[sel]?.scrollIntoView?.({ block: 'nearest' });
    };
    input.oninput = () => { shown = searchCommands(all, input.value); sel = 0; paint(); };
    input.onkeydown = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (shown.length) sel = (sel + 1) % shown.length; paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) sel = (sel - 1 + shown.length) % shown.length; paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(shown[sel]); }
    };
    back.onmousedown = (e) => { if (e.target === back) close(); };
    box.append(input, list); back.append(box); doc.body.append(back);
    paint(); input.focus();
  }
  const onKey = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const k = (e.key || '').toLowerCase();
    if ((mod && e.shiftKey && k === 'p') || (mod && !e.shiftKey && !e.altKey && (k === 'k' || k === 'p')) || (e.key === 'F3' && !mod)) {
      e.preventDefault(); back ? close() : open();
    }
  };
  if (keys) doc.addEventListener('keydown', onKey, true);
  return { open, close, destroy() { close(); doc.removeEventListener('keydown', onKey, true); } };
}
