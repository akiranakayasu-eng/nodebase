import { langOf, pick } from './lang.js';
// A small bar for layout presets: one button per preset (the active one highlighted), plus Save as…, Update, Rename, Delete,
// Export and Import. DOM only; the host decides how a layout is applied (read it back through core.loadLayout) and read.
// createPresetBar({ presets, root, getLayout, apply, notify? }) -> { redraw() }
//   presets: from createPresets; getLayout(): the current layout; apply(layout): show it; notify(msgJa, msgEn): optional message.
export function createPresetBar({ presets, root, getLayout, apply, notify = () => {} }) {
  const doc = root.ownerDocument;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let mode = null; // null | 'save' | 'rename'
  const use = (id) => { const l = presets.get(id); if (!l) return; presets.setActive(id); apply(l); redraw(); };
  function button(label, ja, en, onclick, extra = '') {
    const b = el('button', 'uw-preset-btn ' + extra, label);
    b.type = 'button'; const t = pick(langOf(root), ja, en); b.title = t; b.setAttribute('aria-label', t);
    b.onclick = onclick; return b;
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = el('a'); a.href = url; a.download = name; root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function redraw() {
    root.textContent = '';
    root.classList.add('uw-presets');
    root.setAttribute('role', 'toolbar'); root.setAttribute('aria-label', 'Layout presets');
    const active = presets.active();
    const list = presets.list();
    for (const p of list) {
      const b = button(p.name, `配置「${p.name}」に切り替え`, `Switch to layout "${p.name}"`, () => use(p.id), 'uw-preset' + (p.id === active ? ' uw-preset-on' : ''));
      b.dataset.preset = p.id; b.setAttribute('aria-pressed', String(p.id === active));
      root.append(b);
    }
    if (mode) {
      const inp = el('input', 'uw-preset-name'); inp.type = 'text'; inp.placeholder = '名前 / Name';
      if (mode === 'rename') inp.value = list.find((p) => p.id === active)?.name ?? '';
      const done = (ok) => {
        const v = inp.value.trim(); const m = mode; mode = null;
        if (ok && v) { if (m === 'save') presets.save(v, getLayout()); else presets.rename(active, v); }
        redraw();
      };
      inp.onkeydown = (e) => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); };
      inp.onblur = () => { if (mode) done(false); };
      root.append(inp); inp.focus?.(); inp.select?.();
      return;
    }
    const stored = active !== 'standard';
    root.append(el('span', 'uw-preset-sep'));
    root.append(button('＋', '今の配置を名前を付けて保存', 'Save the current layout as…', () => { mode = 'save'; redraw(); }, 'uw-preset-save'));
    const upd = button('↻', '今の配置で、このプリセットを上書き', 'Overwrite this preset with the current layout', () => { presets.update(active, getLayout()); notify('上書きしました', 'Overwritten'); redraw(); }, 'uw-preset-update');
    const ren = button('✎', 'このプリセットの名前を変える', 'Rename this preset', () => { mode = 'rename'; redraw(); }, 'uw-preset-rename');
    const del = button('✕', 'このプリセットを削除', 'Delete this preset', () => { presets.remove(active); use('standard'); }, 'uw-preset-delete');
    for (const b of [upd, ren, del]) { b.disabled = !stored; root.append(b); }
    root.append(button('⤓', '保存したプリセットをファイルに書き出す', 'Export saved presets to a file', () => download('layout-presets.json', presets.exportJson()), 'uw-preset-export'));
    const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
    file.onchange = async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try { const n = presets.importJson(await f.text()); notify(`${n} 件を読み込みました`, `Imported ${n}`); } catch { notify('読み込めないファイルです', 'Not a presets file'); }
      redraw();
    };
    root.append(file, button('⤒', 'プリセットのファイルを読み込む', 'Import presets from a file', () => file.click(), 'uw-preset-import'));
  }
  redraw();
  return { redraw };
}
