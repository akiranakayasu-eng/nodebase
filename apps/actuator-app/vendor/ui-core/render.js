// Reference browser renderer for ui-core layouts (app-neutral, plain ES module, no dependencies).
// The renderer owns DOM only. Layout changes go through the core; panel contents come from the host:
//   panels.get(kind) -> { title, mount(container, ctx) -> dispose }, ctx = { kind, area, tabId } (tabId is null for version 1 layouts)   (docs/spec/embedding.md section 2)

/** Path of every area ("" is the root, then 'a'/'b' per split), in reading order. Pure. */
export function areaPaths(node, path = '') {
  return node.axis ? [...areaPaths(node.a, path + 'a'), ...areaPaths(node.b, path + 'b')] : [path];
}

export function nodeAt(node, path) {
  for (const c of path) node = node[c];
  return node;
}

/** Ratio for a divider dragged to `pos` inside the box [start, start+size]; clamped like the core (0.05-0.95). Pure. */
export function ratioFromDrag(pos, start, size) {
  const r = (pos - start) / size;
  return Math.min(0.95, Math.max(0.05, r));
}

/**
 * createRenderer({ core, registry, panels, root, layout, context?, onChange? }) -> { layout, setLayout(l), destroy() }
 * - registry: ui-core PanelDef list; panels: Map kind -> { title, mount }.
 * - onChange(layout, op) is called after each user operation the core accepted.
 * - extraItems: [{ id, icon, ja, en, onSelect(path) }] added at the bottom of every area's \u22ef menu (host actions such as "reset layout").
 */
export function createRenderer({ core, registry, panels, root, onChange = () => {}, layout: initial, context = {}, extraItems = [] }) {
  const doc = root.ownerDocument;
  let layout = initial;
  // Panel contents stay mounted while their tab stays in the layout (tab id in version 2): dividers, tab
  // switches and menus never remount them, so a panel keeps its own view state (zoom, scroll).
  const live = new Map(); // key -> { body, dispose }
  const tabButtons = new Map(); // area path -> buttons from the current draw
  let menus = []; // the \u22ef menus of the current draw: only one is open at a time
  let draggedTab;
  let dropMarker;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function apply(op) {
    const next = core.layoutOp({ layout, registry, op });
    if (!next) return false; // not allowed: nothing changes
    layout = next; draw(); onChange(layout, op); return true;
  }

  // Version 2 tabs are { id, kind }: contents are keyed by the tab id, so they survive splits and moves.
  // Plain kind names (version 1) still work: contents are then keyed by (area path, kind).
  const kindOf = (t) => (typeof t === 'string' ? t : t.kind);
  const keyOf = (t, path) => (typeof t === 'string' ? path + '|' + t : t.id);

  function content(path, tab) {
    const kind = kindOf(tab);
    const key = keyOf(tab, path);
    let m = live.get(key);
    if (!m) {
      const body = el('div', 'uw-content');
      const p = panels.get(kind);
      m = { body, dispose: (p && p.mount(body, { kind, area: path, tabId: typeof tab === 'string' ? null : tab.id })) || (() => {}) };
      live.set(key, m);
    }
    return m;
  }

  const title = (kind) => panels.get(kind)?.title ?? kind;
  const iconOf = (kind) => panels.get(kind)?.icon ?? '\u25a1';
  const option = (label, value) => Object.assign(el('option', '', label), { value });

  function clearDropMarker() {
    if (dropMarker) delete dropMarker.dataset.drop;
    dropMarker = undefined;
  }

  function endDrag() {
    clearDropMarker();
    draggedTab = undefined;
  }

  function allowTabDrop(target, path, position) {
    target.ondragover = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = 'move';
      const { side } = position(ev);
      clearDropMarker();
      dropMarker = target;
      target.dataset.drop = side;
    };
    target.ondragleave = (ev) => {
      if (dropMarker === target && !target.contains(ev.relatedTarget)) clearDropMarker();
    };
    target.ondrop = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault();
      ev.stopPropagation();
      const { path: from, index: tab } = draggedTab;
      const { index: slot } = position(ev);
      // The core takes an insertion index after removal from the source area.
      const index = from === path && tab < slot ? slot - 1 : slot;
      endDrag();
      if (from !== path || index !== tab) apply({ type: 'moveTab', from, tab, to: path, index });
    };
  }

  function drawTabs(a, path) {
    const tabs = el('div', 'uw-tab-list');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Panel tabs');
    const buttons = a.tabs.map((tab, i) => {
      const kind = kindOf(tab);
      const active = i === a.active;
      const t = el('button', 'uw-tab' + (active ? ' active' : ''), title(kind));
      t.type = 'button';
      t.title = kind;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      const activate = (index) => {
        if (apply({ type: 'activate', area: path, index })) {
          tabButtons.get(path)?.[index]?.focus();
        }
      };
      t.onclick = () => activate(i);
      t.onkeydown = (ev) => {
        if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        let index;
        switch (ev.key) {
          case 'ArrowLeft': index = (i + a.tabs.length - 1) % a.tabs.length; break;
          case 'ArrowRight': index = (i + 1) % a.tabs.length; break;
          case 'Home': index = 0; break;
          case 'End': index = a.tabs.length - 1; break;
          default: return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        activate(index);
      };
      t.draggable = true;
      t.ondragstart = (ev) => {
        draggedTab = { path, index: i };
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('application/x-ui-web-tab', String(i));
      };
      t.ondragend = endDrag;
      allowTabDrop(t, path, (ev) => {
        const { left, width } = t.getBoundingClientRect();
        const trailingHalf = ev.clientX >= left + width / 2;
        return { side: trailingHalf ? 'after' : 'before', index: trailingHalf ? i + 1 : i };
      });
      return t;
    });
    tabButtons.set(path, buttons);
    tabs.append(...buttons);
    allowTabDrop(tabs, path, () => ({ side: 'after', index: a.tabs.length }));
    return tabs;
  }

  // Area actions: one row per action, an icon plus a short Japanese / English name (also the tooltip).
  function drawControls(a, path, paths, kinds, mode = 'area') {
    const controls = el('div', 'uw-controls');
    const row = (icon, ja, en) => {
      const r = el('div', 'uw-row');
      const i = el('span', 'uw-ico', icon); i.setAttribute('aria-hidden', 'true');
      r.append(i);
      return r;
    };
    const named = (node, ja, en) => {
      node.title = `${ja} / ${en}`;
      node.setAttribute('aria-label', `${ja} / ${en}`);
      return node;
    };
    const action = (cls, icon, ja, en, op) => {
      const r = row(icon);
      const b = el('button', cls + ' uw-act');
      b.type = 'button';
      b.append(el('span', 'uw-ja', ja), el('span', 'uw-en', en));
      named(b, ja, en);
      b.onclick = () => apply(op);
      r.append(b);
      return { r, b };
    };
    const picker = (cls, placeholderJa, placeholderEn, onSelect) => {
      const menu = el('select', cls);
      named(menu, placeholderJa, placeholderEn);
      menu.append(option(`${placeholderJa} / ${placeholderEn}`, ''));
      menu.onchange = () => {
        const value = menu.value;
        menu.value = '';
        if (value) onSelect(value);
      };
      return menu;
    };

    // Add a panel beside this area: first the direction (right / left / below / above), then which kind goes in.
    const DIRS = [
      ['h', 'after', '◫', '右にパネルを追加', 'Add panel right'],
      ['h', 'before', '◨', '左にパネルを追加', 'Add panel left'],
      ['v', 'after', '⬒', '下にパネルを追加', 'Add panel below'],
      ['v', 'before', '⬓', '上にパネルを追加', 'Add panel above'],
    ];
    const cls = (ax, side) => `uw-split-${ax}${side === 'before' ? '-before' : ''}`;
    const addRows = (into) => {
      let axis = 'h', side = 'after';
      const kindPick = picker('uw-add', 'どのパネルを追加する？', 'Which panel?', (kind) => apply(side === 'before'
        ? { type: 'split', area: path, axis, ratio: 0.5, kind, side }
        : { type: 'split', area: path, axis, ratio: 0.5, kind }));
      for (const kind of kinds) kindPick.append(option(title(kind), kind));
      kindPick.hidden = true;
      for (const [ax, sd, icon, ja, en] of DIRS) {
        const r = row(icon);
        const b = el('button', `${cls(ax, sd)} uw-act`);
        b.type = 'button';
        b.append(el('span', 'uw-ja', ja), el('span', 'uw-en', en));
        named(b, ja, en);
        b.disabled = kinds.length === 0;
        b.onclick = () => { axis = ax; side = sd; kindPick.hidden = false; kindPick.focus?.(); };
        r.append(b);
        into.append(r);
      }
      const pickRow = el('div', 'uw-row uw-pick');
      pickRow.append(kindPick);
      into.append(pickRow);
    };
    // Take the shown tab out of a multi-tab area into its own area (the way back after a Join).
    const OUT = [
      ['h', 'after', '\u25eb', 'このタブを右へ分けて出す', 'Move this tab out to the right'],
      ['h', 'before', '\u25e8', 'このタブを左へ分けて出す', 'Move this tab out to the left'],
      ['v', 'after', '\u2b12', 'このタブを下へ分けて出す', 'Move this tab out below'],
      ['v', 'before', '\u2b13', 'このタブを上へ分けて出す', 'Move this tab out above'],
    ];
    const splitOutRows = (into) => {
      if (a.tabs.length < 2) return;
      for (const [ax, sd, icon, ja, en] of OUT) {
        const op = { type: 'splitTab', area: path, index: a.active, axis: ax, ratio: 0.5 };
        if (sd === 'before') op.side = sd;
        into.append(action(`uw-out-${ax}${sd === 'before' ? '-before' : ''}`, icon, ja, en, op).r);
      }
    };
    if (mode === 'header') {
      // the header menu: panel type list, then add / split-out
      controls.append(el('div', 'uw-head', 'パネルの種類 / Panel type'));
      const current = kindOf(a.tabs[a.active]);
      for (const kind of kinds.length ? registry.map((d) => d.kind) : []) {
        const r = row(iconOf(kind));
        const b = el('button', 'uw-kindrow uw-act');
        b.type = 'button';
        b.dataset.kind = kind;
        b.append(el('span', 'uw-ja', title(kind)), el('span', 'uw-en', kind));
        const op = { type: 'setKind', area: path, index: a.active, kind };
        const allowed = kind === current || (core.canLayoutOp ? core.canLayoutOp({ layout, registry, op }) : true);
        b.disabled = !allowed;
        if (!allowed) b.title = '使えません: 核が拒否します（必須・上限など）/ Not available: refused by the core (required or at its limit)';
        if (kind === current) b.setAttribute('aria-current', 'true');
        b.onclick = () => apply(op);
        r.append(b);
        controls.append(r);
      }
      controls.append(el('div', 'uw-sep'));
      addRows(controls);
      if (a.tabs.length > 1) { controls.append(el('div', 'uw-sep')); splitOutRows(controls); }
    } else {
    addRows(controls);
    splitOutRows(controls);
    // Change the open panel's kind in place (the header menu does the same with a list).
    if (kinds.length > 0 && a.tabs.length > 0) {
      const r = row('\u21bb');
      const sw = picker('uw-kind', 'このパネルの種類を変える', 'Change panel type…', (kind) => apply({ type: 'setKind', area: path, index: a.active, kind }));
      for (const kind of kinds) sw.append(option(title(kind), kind));
      r.append(sw);
      controls.append(r);
    }


    const sibling = path.slice(0, -1) + (path.endsWith('a') ? 'b' : 'a');
    if (path && paths.includes(sibling)) {
      controls.append(action('uw-join', '\u29c9', '隣と結合', 'Join with neighbour', { type: 'join', keep: path, remove: sibling }).r);
    }
    if (paths.length > 1) {
      const r = row('\u21c4');
      const swap = picker('uw-swap', '他のパネルと場所を入れ替え', 'Swap place with…', (other) => apply({ type: 'swap', a: path, b: other }));
      paths.forEach((other) => {
        if (other === path) return;
        const area = nodeAt(layout.root, other);
        swap.append(option(title(kindOf(area.tabs[area.active])), other));
      });
      r.append(swap);
      controls.append(r);
    }
    const col = a.collapsed
      ? action('uw-collapse', '\u25b8', '開く', 'Expand', { type: 'setCollapsed', area: path, collapsed: false })
      : action('uw-collapse', '\u25be', '折りたたむ', 'Collapse', { type: 'setCollapsed', area: path, collapsed: true });
    col.b.setAttribute('aria-expanded', String(!a.collapsed));
    controls.append(col.r);
    controls.append(action('uw-close', '\u2715', 'このパネルを閉じる', 'Close this panel', { type: 'close', area: path }).r);
    for (const item of extraItems) {
      const r = row(item.icon || '\u2022');
      const b = el('button', `uw-extra uw-extra-${item.id} uw-act`);
      b.type = 'button';
      b.append(el('span', 'uw-ja', item.ja), el('span', 'uw-en', item.en));
      named(b, item.ja, item.en);
      b.onclick = () => item.onSelect(path);
      r.append(b);
      controls.append(r);
    }
    }
    // One "\u22ef" menu keeps the tab row on one line, also in narrow side panels.
    const more = el('details', 'uw-more');
    const summary = mode === 'header' ? el('summary', 'uw-more-btn uw-kind-btn') : el('summary', 'uw-more-btn', '\u22ef');
    if (mode === 'header') {
      const kind = kindOf(a.tabs[a.active]);
      summary.append(el('span', 'uw-ico', iconOf(kind)), el('span', 'uw-caret', '\u25be'));
      named(summary, `${title(kind)}: パネルの種類を変える`, `${title(kind)}: change panel type`);
    } else {
      named(summary, 'この領域の操作', 'Area actions');
    }
    more.append(summary, controls);
    more.ontoggle = () => {
      if (!more.open) return;
      for (const m of menus) if (m !== more) m.open = false;
      placeMenu(summary, controls);
    };
    menus.push(more);
    return more;
  }

  function drawArea(a, path, wanted, paths, kinds) {
    const box = el('div', 'uw-area'); box.dataset.path = path;
    const bar = el('div', 'uw-tabs');
    bar.append(...(a.tabs.length ? [drawControls(a, path, paths, kinds, 'header')] : []), drawTabs(a, path), drawControls(a, path, paths, kinds));
    const body = el('div', 'uw-body');
    const active = a.tabs[a.active];
    const activeKey = active === undefined ? null : keyOf(active, path);
    body.hidden = a.collapsed;
    body.setAttribute('role', 'tabpanel');
    body.setAttribute('aria-label', title(kindOf(active)));
    const seen = new Set();
    for (const tab of a.tabs) {
      const key = keyOf(tab, path);
      if (seen.has(key)) continue;
      seen.add(key);
      wanted.add(key);
      const visible = key === activeKey && !a.collapsed;
      const mounted = visible ? content(path, tab) : live.get(key);
      if (!mounted) continue;
      mounted.body.style.display = visible ? '' : 'none';
      body.append(mounted.body);
    }
    box.append(bar, body);
    return box;
  }

  function drawNode(n, path, wanted, paths, kinds) {
    if (!n.axis) return drawArea(n, path, wanted, paths, kinds);
    const wrap = el('div', 'uw-split ' + (n.axis === 'h' ? 'uw-flow-h' : 'uw-flow-v'));
    wrap.style.display = 'flex'; wrap.style.flexDirection = n.axis === 'h' ? 'row' : 'column';
    const a = drawNode(n.a, path + 'a', wanted, paths, kinds);
    const b = drawNode(n.b, path + 'b', wanted, paths, kinds);
    a.style.flex = `${n.ratio} 1 0`; b.style.flex = `${1 - n.ratio} 1 0`;
    const bar = el('div', 'uw-divider ' + n.axis); bar.dataset.path = path;
    bar.onpointerdown = (ev) => {
      try { bar.setPointerCapture?.(ev.pointerId); } catch {}
      ev.preventDefault?.();
      const r = wrap.getBoundingClientRect();
      const move = (e) => {
        const ratio = n.axis === 'h' ? ratioFromDrag(e.clientX, r.left, r.width) : ratioFromDrag(e.clientY, r.top, r.height);
        a.style.flex = `${ratio} 1 0`; b.style.flex = `${1 - ratio} 1 0`; bar._ratio = ratio;
      };
      const up = () => { doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', up); if (bar._ratio != null) apply({ type: 'resize', split: path, ratio: bar._ratio }); };
      doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', up);
    };
    wrap.append(a, bar, b);
    return wrap;
  }

  function draw() {
    endDrag();
    tabButtons.clear();
    menus = [];
    const wanted = new Set();
    const tree = drawNode(layout.root, '', wanted, areaPaths(layout.root), core.kinds(registry, context));
    for (const [key, m] of live) if (!wanted.has(key)) { m.dispose(); live.delete(key); }
    root.textContent = '';
    root.append(tree);
  }
  // Open the popover where it fits: right edge under the button, pulled inside the window, upward near the bottom.
  function placeMenu(button, menu) {
    const win = doc.defaultView;
    if (!win || !button.getBoundingClientRect) return;
    const pad = 4, vw = win.innerWidth, vh = win.innerHeight;
    menu.style.position = 'fixed';
    menu.style.maxHeight = `${vh - pad * 2}px`;
    menu.style.overflowY = 'auto';
    const b = button.getBoundingClientRect(), m = menu.getBoundingClientRect();
    const left = Math.max(pad, Math.min(b.right - m.width, vw - m.width - pad));
    let top = b.bottom + pad;
    if (top + m.height > vh - pad) top = Math.max(pad, b.top - m.height - pad);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }
  // Close the open \u22ef menu with a click outside it or with Esc.
  const closeMenus = () => { for (const m of menus) m.open = false; };
  const onDocPointer = (ev) => { if (!ev.target?.closest?.('.uw-more')) closeMenus(); };
  const onDocKey = (ev) => {
    if (ev.key !== 'Escape') return;
    const open = menus.find((m) => m.open);
    if (!open) return;
    closeMenus();
    open.children[0]?.focus?.();
  };
  doc.addEventListener?.('pointerdown', onDocPointer, true);
  doc.addEventListener?.('keydown', onDocKey);
  function destroy() {
    doc.removeEventListener?.('pointerdown', onDocPointer, true);
    doc.removeEventListener?.('keydown', onDocKey);
    endDrag();
    tabButtons.clear();
    for (const m of live.values()) m.dispose();
    live.clear();
    root.textContent = '';
  }
  draw();
  return { get layout() { return layout; }, setLayout(l) { layout = l; draw(); }, destroy };
}
