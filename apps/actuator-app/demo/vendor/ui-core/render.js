// Reference browser renderer for ui-core layouts (app-neutral, plain ES module, no dependencies).
// The renderer owns DOM only. Layout changes go through the core; panel contents come from the host:
//   panels.get(kind) -> { title, mount(container, ctx) -> dispose }   (docs/spec/embedding.md section 2)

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
 * createRenderer({ core, registry, panels, root, document? }) -> { layout, setLayout(l), destroy() }
 * - registry: ui-core PanelDef list; panels: Map kind -> { title, mount }.
 * - onChange(layout, op) is called after each user operation the core accepted.
 */
export function createRenderer({ core, registry, panels, root, onChange = () => {}, layout: initial, context = {} }) {
  const doc = root.ownerDocument;
  let layout = initial;
  // Panel contents stay mounted while their (area path, kind) stays in the layout: dividers, tab
  // switches and menus never remount them, so a panel keeps its own view state (zoom, scroll).
  // Contents are remounted only when their area path changes (split, close, join, swap, moveTab).
  const live = new Map(); // key -> { body, dispose }
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function apply(op) {
    const next = core.layoutOp({ layout, registry, op });
    if (!next) return false; // not allowed: nothing changes
    layout = next; draw(); onChange(layout, op); return true;
  }

  function content(path, kind) {
    const key = path + '|' + kind;
    let m = live.get(key);
    if (!m) {
      const body = el('div', 'uw-content');
      const p = panels.get(kind);
      m = { body, dispose: (p && p.mount(body, { kind, area: path })) || (() => {}) };
      live.set(key, m);
    }
    return m;
  }

  function drawArea(a, path, wanted) {
    const box = el('div', 'uw-area'); box.dataset.path = path;
    const bar = el('div', 'uw-tabs');
    a.tabs.forEach((kind, i) => {
      const t = el('button', 'uw-tab' + (i === a.active ? ' active' : ''), panels.get(kind)?.title ?? kind);
      t.type = 'button'; t.title = kind;
      t.onclick = () => apply({ type: 'activate', area: path, index: i });
      bar.append(t);
    });
    const menu = el('select', 'uw-add'); // adds a panel kind in a split to the right (only kinds whose poll is true)
    menu.append(Object.assign(el('option', '', '+'), { value: '' }));
    for (const kind of core.kinds(registry, context)) menu.append(Object.assign(el('option', '', panels.get(kind)?.title ?? kind), { value: kind }));
    menu.onchange = () => { if (menu.value) apply({ type: 'split', area: path, axis: 'h', ratio: 0.5, kind: menu.value }); };
    const close = el('button', 'uw-close', '\u00d7'); close.type = 'button'; close.title = 'close';
    close.onclick = () => apply({ type: 'close', area: path });
    bar.append(menu, close);
    const body = el('div', 'uw-body');
    a.tabs.forEach((kind, i) => {
      wanted.add(path + '|' + kind);
      if (i === a.active && !a.collapsed) { const m = content(path, kind); m.body.style.display = ''; body.append(m.body); }
      else if (live.has(path + '|' + kind)) { const m = live.get(path + '|' + kind); m.body.style.display = 'none'; body.append(m.body); }
    });
    box.append(bar, body);
    return box;
  }

  function drawNode(n, path, wanted) {
    if (!n.axis) return drawArea(n, path, wanted);
    const wrap = el('div', 'uw-split ' + (n.axis === 'h' ? 'row' : 'col'));
    wrap.style.display = 'flex'; wrap.style.flexDirection = n.axis === 'h' ? 'row' : 'column';
    const a = drawNode(n.a, path + 'a', wanted), b = drawNode(n.b, path + 'b', wanted);
    a.style.flex = `${n.ratio} 1 0`; b.style.flex = `${1 - n.ratio} 1 0`;
    const bar = el('div', 'uw-divider ' + n.axis); bar.dataset.path = path;
    bar.onpointerdown = (ev) => {
      bar.setPointerCapture?.(ev.pointerId);
      const r = wrap.getBoundingClientRect();
      const move = (e) => {
        const ratio = n.axis === 'h' ? ratioFromDrag(e.clientX, r.left, r.width) : ratioFromDrag(e.clientY, r.top, r.height);
        a.style.flex = `${ratio} 1 0`; b.style.flex = `${1 - ratio} 1 0`; bar._ratio = ratio;
      };
      const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); if (bar._ratio != null) apply({ type: 'resize', split: path, ratio: bar._ratio }); };
      bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
    };
    wrap.append(a, bar, b);
    return wrap;
  }

  function draw() {
    const wanted = new Set();
    const tree = drawNode(layout.root, '', wanted);
    for (const [key, m] of live) if (!wanted.has(key)) { m.dispose(); live.delete(key); }
    root.textContent = '';
    root.append(tree);
  }
  function destroy() { for (const m of live.values()) m.dispose(); live.clear(); root.textContent = ''; }
  draw();
  return { get layout() { return layout; }, setLayout(l) { layout = l; draw(); }, destroy };
}
