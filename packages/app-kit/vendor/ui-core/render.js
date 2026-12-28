// Reference browser renderer for ui-core layouts (app-neutral, plain ES module, no dependencies).
// The renderer owns DOM only. Layout changes go through the core; panel contents come from the host:
//   panels.get(kind) -> { title, mount(container, ctx) -> dispose, actions?(ctx) -> [{ id, icon, ja, en, run(ctx), disabled?, why?, pressed? }] }, ctx = { kind, area, tabId } (tabId is null for version 1 layouts)   (docs/spec/embedding.md section 2)

/** Path of every area ("" is the root, then 'a'/'b' per split), in reading order. Pure. */
/** Where in an area a dragged tab would land: the nearest edge when the pointer is within 25% of it, else the centre. Pure. */
export function dropZone(rect, x, y) {
  const fx = (x - rect.left) / rect.width, fy = (y - rect.top) / rect.height;
  const d = [['left', fx], ['right', 1 - fx], ['top', fy], ['bottom', 1 - fy]].sort((p, q) => p[1] - q[1])[0];
  return d[1] < 0.25 ? d[0] : 'center';
}
/** Window edge: within `edge` px of the outer border of the whole renderer, the nearest edge (else null). Pure. */
export function windowZone(rect, x, y, edge = 16) {
  const d = [['left', x - rect.left], ['right', rect.left + rect.width - x], ['top', y - rect.top], ['bottom', rect.top + rect.height - y]].sort((p, q) => p[1] - q[1])[0];
  return d[1] >= 0 && d[1] <= edge ? d[0] : null;
}
/** Ctrl while dragging a divider: the nearest round split (1/4, 1/3, 1/2, 2/3, 3/4) when within 3% of it. Pure. */
export function snapRatio(r) {
  let best = r, d = 0.03;
  for (const t of [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4]) if (Math.abs(r - t) <= d) { best = t; d = Math.abs(r - t); }
  return best;
}
const ZONE_OP = { left: ['h', 'before'], right: ['h', 'after'], top: ['v', 'before'], bottom: ['v', 'after'] };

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

/** Keep both sides of a dragged divider at least minA / minB pixels; when they cannot both fit, fall back to 0.05-0.95. Pure. */
export function clampRatio(ratio, size, minA, minB) {
  if (!(size > 0) || minA + minB >= size) return Math.min(0.95, Math.max(0.05, ratio));
  return Math.min(1 - minB / size, Math.max(minA / size, ratio));
}

/**
 * createRenderer({ core, registry, panels, root, layout, context?, onChange? }) -> { layout, setLayout(l), destroy() }
 * - registry: ui-core PanelDef list; panels: Map kind -> { title, mount }.
 * - onChange(layout, op) is called after each user operation the core accepted.
 * - Tab note: a panel may give `tabNote(ctx) -> string` (and `tabNoteChars`): a short monospaced text drawn right after its tabs (an app's version / revision). Refreshed with `refreshPanelActions()`.
 * - Panel actions: a panel may list buttons for the shown tab with `actions(ctx)`; they appear at the right of the tab row, next to the \u22ef menu
 *   When they do not fit, only that part scrolls sideways (mouse wheel, Shift+wheel or Ctrl+wheel over it, like a Blender header; the tab names stay put)
 *   and a faint fade marks the hidden side. `disabled` + `why` grey one out and say why (in its tooltip); `pressed` marks a toggle.
 *   After a run the renderer re-reads them; call `refreshPanelActions()` when the host's state changes by itself.
 * - Maximize: setMaximized(path | null) shows one area over the whole window (the others stay mounted, only hidden); `maximized` reads it;
 *   onMaximize(path | null) is called when the user toggles it in an area's \u22ef menu.
 * - Narrow windows (root narrower than 640px): areas stack in one column, each a readable height, and the window scrolls.
 * - extraItems: [{ id, icon, ja, en, onSelect(path), when?(path, area) }] added at the bottom of every area's \u22ef menu (host actions such as "reset layout").
 */
import { langOf, pick, LANGS } from './lang.js';
import { createIcon } from './icons.js';

export function createRenderer({ core, registry, panels, root, onChange = () => {}, onMaximize = () => {}, layout: initial, context = {}, extraItems = [], lang: langOption, foldDir: foldDirOption = 'auto', foldTrail: foldTrailOption = true }) {
  const doc = root.ownerDocument;
  // the drop band of a window edge is drawn inside root, so root must be a positioning context
  if (doc.defaultView?.getComputedStyle?.(root).position === 'static') root.style.position = 'relative';
  let layout = initial;
  // How an area folds: 'auto' = vertically (a narrow strip with the title turned 90 degrees, like a Blender sidebar) when it sits side by side with another area, horizontally (to its header bar) otherwise; 'horizontal' = always to the header bar.
  let foldDir = foldDirOption === 'horizontal' ? 'horizontal' : 'auto';
  let foldTimer = 0; const FOLD_DELAY = 250;
  let stripOpenAt = 0; // when a folded strip was last opened by a click (see the double click handler)
  const setFoldDir = (v) => { const next = v === 'horizontal' ? 'horizontal' : 'auto'; if (next === foldDir) return; foldDir = next; draw(); };
  let lang = LANGS.includes(langOption) ? langOption : LANGS.includes(root.getAttribute?.('data-uw-lang')) ? root.getAttribute('data-uw-lang') : langOf(root);
  if (LANGS.includes(langOption) || (!root.hasAttribute?.('data-uw-lang') && !root.closest?.('[data-uw-lang]'))) root.setAttribute('data-uw-lang', lang); // English unless the host says otherwise
  const L = (ja, en) => pick(lang, ja, en); // text for tooltips, aria-labels and <option>
  let maximized = null; // area path shown alone, or null
  // Panel contents stay mounted while their tab stays in the layout (tab id in version 2): dividers, tab
  // switches and menus never remount them, so a panel keeps its own view state (zoom, scroll).
  const live = new Map(); // key -> { kind, body, dispose }
  const areaEls = new Map(); // area path -> element of the current draw
  let pins = null; // area path -> { w, h } px of `pin: true` areas just before a fold: they keep that size while other areas fold (see pinSize)
  const tabButtons = new Map(); // area path -> buttons from the current draw
  let menus = []; // the \u22ef menus of the current draw: only one is open at a time
  let draggedTab;
  let dropMarker;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // 0.27.0: when an area folds, a short faint afterimage of it shrinks toward the strip it became (shows which way it went). It is an overlay (pointer-events none, outside the
  // layout): nothing else moves, and the layout after the fold is exactly the same. Off for prefers-reduced-motion, an ancestor [data-uw-motion="off"], or foldTrail: false.
  let foldTrail = foldTrailOption !== false;
  const TRAIL_MS = 180;
  const trail = el('div', 'uw-trail'); trail.setAttribute('aria-hidden', 'true');
  const trailOn = () => foldTrail && !doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches && !root.closest?.('[data-uw-motion="off"]');
  const rectOf = (e) => (e && typeof e.getBoundingClientRect === 'function' ? e.getBoundingClientRect() : null);
  function spawnTrail(from, to, label) {
    const rr = rectOf(root); if (!from || !to || !rr || typeof trail.animate !== 'function' || from.width < 8 || from.height < 8) return;
    const g = el('div', 'uw-trail-ghost', label);
    g.style.left = `${from.left - rr.left}px`; g.style.top = `${from.top - rr.top}px`; g.style.width = `${from.width}px`; g.style.height = `${from.height}px`;
    trail.append(g);
    const sx = Math.max(0.02, to.width / from.width), sy = Math.max(0.02, to.height / from.height);
    const a = g.animate([{ transform: 'translate(0px, 0px) scale(1, 1)', opacity: 0.5 }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${sx}, ${sy})`, opacity: 0 }], { duration: TRAIL_MS, easing: 'ease-in', fill: 'forwards' });
    const done = () => g.remove?.(); a.onfinish = done; a.oncancel = done;
  }
  const setFoldTrail = (v) => { foldTrail = v !== false; };

  // Layout history (panel Undo/Redo): separate from the host's own Undo, covers every layout change made through this renderer.
  const HISTORY_MAX = 100;
  const past = [], future = [];
  const closed = []; // closed tabs, newest last: { kind, area } for "reopen closed tab"
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const remember = (before) => { if (same(before, layout)) return; past.push(before); if (past.length > HISTORY_MAX) past.shift(); future.length = 0; };
  function apply(op) {
    const before = layout;
    // note what a close is about to remove, so "reopen closed tab" can bring it back
    let gone = [];
    if (op.type === 'closeTab') { const t = nodeAt(layout.root, op.area)?.tabs[op.index]; if (t) gone = [{ kind: kindOf(t), area: op.area }]; }
    else if (op.type === 'close') gone = (nodeAt(layout.root, op.area)?.tabs || []).map((t) => ({ kind: kindOf(t), area: op.area }));
    const next = core.layoutOp({ layout, registry, op });
    if (!next) return false; // not allowed: nothing changes
    // registry `pin: true` (Library, Inspector): when another area folds, the freed room goes to the unpinned neighbour (Canvas) and the pinned area keeps
    // its width / height; unfolding (or any other layout change) lets the ratios decide again, so everything returns to where it was.
    if (op.type === 'setCollapsed' && op.collapsed) {
      pins = pins || new Map();
      for (const q of areaPaths(layout.root)) {
        const nd = nodeAt(layout.root, q), el = areaEls.get(q);
        if (!nd || nd.collapsed || !el || pins.has(q) || !nd.tabs.every((t) => registry.find((d) => d.kind === kindOf(t))?.pin === true)) continue;
        const r = el.getBoundingClientRect(); pins.set(q, { w: r.width, h: r.height });
      }
    } else if (op.type !== 'activate' && op.type !== 'setCollapsed') pins = null;
    const trailFrom = op.type === 'setCollapsed' && op.collapsed && trailOn() ? rectOf(areaEls.get(op.area)) : null;
    const trailLabel = trailFrom ? (nodeAt(layout.root, op.area)?.tabs || []).map((t) => title(kindOf(t)))[nodeAt(layout.root, op.area)?.active || 0] || '' : '';
    layout = next; if (pins && !areaPaths(layout.root).some((q) => nodeAt(layout.root, q).collapsed)) pins = null; // everything is open again
    if (op.type !== 'activate') remember(before); // switching the shown tab is view state, not worth an Undo step
    closed.push(...gone); if (closed.length > 50) closed.splice(0, closed.length - 50);
    draw(); if (trailFrom) spawnTrail(trailFrom, rectOf(areaEls.get(op.area)), trailLabel); onChange(layout, op); return true;
  }
  function stepHistory(from, to, why) {
    if (!from.length) return false;
    to.push(layout); layout = from.pop();
    draw(); onChange(layout, { type: why }); return true;
  }

  // Version 2 tabs are { id, kind }: contents are keyed by the tab id, so they survive splits and moves.
  // Plain kind names (version 1) still work: contents are then keyed by (area path, kind).
  const kindOf = (t) => (typeof t === 'string' ? t : t.kind);
  const keyOf = (t, path) => (typeof t === 'string' ? path + '|' + t : t.id);

  // What is mounted for a tab. setKind keeps the tab id, so contents of another kind under the same key are the previous panel's: take them down (0.28.1).
  function mountedFor(key, kind) {
    const m = live.get(key);
    if (!m || m.kind === kind) return m;
    m.dispose(); m.body.remove?.(); live.delete(key);
    return undefined;
  }
  function content(path, tab) {
    const kind = kindOf(tab);
    const key = keyOf(tab, path);
    let m = mountedFor(key, kind);
    if (!m) {
      const body = el('div', 'uw-content');
      const p = panels.get(kind);
      m = { kind, body, dispose: (p && p.mount(body, { kind, area: path, tabId: typeof tab === 'string' ? null : tab.id })) || (() => {}) };
      live.set(key, m);
    }
    return m;
  }

  const title = (kind) => (lang === 'ja' ? panels.get(kind)?.titleJa : lang === 'en' ? panels.get(kind)?.titleEn : undefined) ?? panels.get(kind)?.title ?? kind;
  const titleJa = (kind) => panels.get(kind)?.titleJa ?? panels.get(kind)?.title ?? kind;
  const titleEn = (kind) => panels.get(kind)?.titleEn ?? panels.get(kind)?.title ?? kind;
  const iconOf = (kind) => panels.get(kind)?.icon ?? '\u25a1';
  const option = (label, value) => Object.assign(el('option', '', label), { value });

  let dropBand;
  function clearDropMarker() {
    if (dropMarker) delete dropMarker.dataset.drop;
    dropMarker = undefined;
    if (dropBand) { dropBand.remove?.(); dropBand = undefined; }
  }
  // Translucent band that shows where a dragged tab would land: half the area for an edge, the whole area for the centre.
  function showBand(host, zone) {
    if (dropBand && dropBand.parentNode !== host) { dropBand.remove?.(); dropBand = undefined; }
    if (!dropBand) { dropBand = el('div', 'uw-dropband'); host.append(dropBand); }
    const r = { wleft: [0, 0, 25, 100], wright: [75, 0, 25, 100], wtop: [0, 0, 100, 25], wbottom: [0, 75, 100, 25], left: [0, 0, 50, 100], right: [50, 0, 50, 100], top: [0, 0, 100, 50], bottom: [0, 50, 100, 50], center: [0, 0, 100, 100], between: [0, 0, 100, 100] }[zone];
    dropBand.dataset.zone = zone;
    Object.assign(dropBand.style, { left: r[0] + '%', top: r[1] + '%', width: r[2] + '%', height: r[3] + '%' });
  }
  // An edge drop needs room: both the area and the dragged panel must keep their registry minimum size (the Header never gets squashed, a wide
  // Timeline does not go into a narrow column). Without room the edge is not a drop target (the centre still is).
  function edgeDropFits(box, path, zone) {
    if (!draggedTab) return false;
    const [axis] = ZONE_OP[zone];
    const target = nodeAt(layout.root, path), src = nodeAt(layout.root, draggedTab.path);
    const kN = src && src.tabs[draggedTab.index] != null ? kindOf(src.tabs[draggedTab.index]) : null;
    if (!target || !kN) return true;
    const dN = registry.find((d) => d.kind === kN) || {};
    const minN = (ax) => Math.max(ax === 'h' ? MIN_PX : MIN_PX_H, dN.minSize?.[ax === 'h' ? 'w' : 'h'] || 0);
    const r = box.getBoundingClientRect();
    const along = axis, cross = axis === 'h' ? 'v' : 'h';
    const size = (ax) => (ax === 'h' ? r.width : r.height);
    if (size(along) - 6 < minAlong(target, along) + minN(along)) return false;
    return size(cross) >= Math.max(minAlong(target, cross), minN(cross));
  }
  // The whole area accepts a dragged tab: edge = new area beside it, centre = the tab joins this area.
  function allowAreaDrop(box, path, a) {
    box.ondragover = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      let zone = dropZone(box.getBoundingClientRect(), ev.clientX, ev.clientY);
      if (zone !== 'center' && !edgeDropFits(box, path, zone)) { ev.dataTransfer.dropEffect = 'none'; if (dropMarker) delete dropMarker.dataset.drop; dropMarker = undefined; clearDropMarker(); return; }
      if (dropMarker) delete dropMarker.dataset.drop;
      dropMarker = undefined;
      showBand(box, zone);
    };
    // A folded strip is all tab row, so a drop on it used to become one more tab of that strip. Its outer 40% on each side (the cross axis of the strip)
    // adds a new folded strip beside it instead, so folded panels line up; the middle 20% still joins the strip as a tab.
    if (a.collapsed) {
      const stripZone = (ev) => {
        const r = box.getBoundingClientRect(), v = box.dataset.fold === 'v';
        const f = v ? (ev.clientX - r.left) / (r.width || 1) : (ev.clientY - r.top) / (r.height || 1);
        return f < 0.4 ? (v ? 'left' : 'top') : f > 0.6 ? (v ? 'right' : 'bottom') : 'center';
      };
      const ownLast = () => draggedTab && draggedTab.path === path && a.tabs.length === 1;
      box.addEventListener('dragover', (ev) => {
        if (!draggedTab || ownLast()) return;
        const zone = stripZone(ev);
        if (zone === 'center') return;
        ev.preventDefault(); ev.stopPropagation();
        ev.dataTransfer.dropEffect = 'move';
        if (dropMarker) delete dropMarker.dataset.drop;
        dropMarker = undefined;
        showBand(box, zone);
      }, true);
      box.addEventListener('drop', (ev) => {
        if (!draggedTab || ownLast()) return;
        const zone = stripZone(ev);
        if (zone === 'center') return;
        ev.preventDefault(); ev.stopPropagation();
        const { path: from, index: tab } = draggedTab;
        const src = nodeAt(layout.root, from), moved = src && src.tabs[tab] != null ? JSON.stringify(src.tabs[tab]) : null;
        endDrag();
        const [axis, side] = ZONE_OP[zone];
        apply({ type: 'dropTab', from, tab, to: path, axis, ratio: 0.5, ...(side === 'before' ? { side } : {}) });
        // the new area is folded too, so the strips stay a lineup (its path is found by its tab: removing an emptied source area shifts paths)
        const np = moved && areaPaths(layout.root).find((q) => { const nd = nodeAt(layout.root, q); return nd.tabs.length === 1 && JSON.stringify(nd.tabs[0]) === moved && !nd.collapsed; });
        if (np != null) apply({ type: 'setCollapsed', area: np, collapsed: true });
      }, true);
    }
    box.ondragleave = (ev) => { if (!box.contains(ev.relatedTarget)) clearDropMarker(); };
    box.ondrop = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault();
      const { path: from, index: tab } = draggedTab;
      const zone = dropZone(box.getBoundingClientRect(), ev.clientX, ev.clientY);
      const fits = zone === 'center' || edgeDropFits(box, path, zone);
      endDrag();
      if (!fits) return;
      if (zone === 'center') { if (from !== path) apply({ type: 'moveTab', from, tab, to: path, index: a.tabs.length }); return; }
      const [axis, side] = ZONE_OP[zone];
      apply({ type: 'dropTab', from, tab, to: path, axis, ratio: 0.5, ...(side === 'before' ? { side } : {}) });
    };
  }
  const overTabRow = (ev) => !!ev.target?.closest?.('.uw-tab-list, .uw-tab');
  // The outer edge of the whole window also accepts a dragged tab: it becomes a new area along that whole edge (a quarter of the window).
  root.addEventListener('dragover', (ev) => {
    if (!draggedTab) return;
    if (overTabRow(ev)) return; // a tab row at the window's edge reorders tabs; it is not a window-edge drop
    const zone = windowZone(root.getBoundingClientRect(), ev.clientX, ev.clientY);
    if (!zone) return;
    ev.preventDefault(); ev.stopPropagation();
    ev.dataTransfer.dropEffect = 'move';
    if (dropMarker) delete dropMarker.dataset.drop;
    dropMarker = undefined;
    showBand(root, 'w' + zone);
  }, true);
  root.addEventListener('drop', (ev) => {
    if (!draggedTab) return;
    if (overTabRow(ev)) return;
    const zone = windowZone(root.getBoundingClientRect(), ev.clientX, ev.clientY);
    if (!zone) return;
    ev.preventDefault(); ev.stopPropagation();
    const { path: from, index: tab } = draggedTab;
    endDrag();
    const [axis, side] = ZONE_OP[zone];
    apply({ type: 'dropTabWindow', from, tab, axis, ratio: side === 'before' ? 0.25 : 0.75, side });
  }, true);
  root.addEventListener('dragleave', (ev) => { if (dropBand && dropBand.parentNode === root && !root.contains(ev.relatedTarget)) clearDropMarker(); });
  // A divider accepts a dragged tab too: it becomes a new area between the two neighbours.
  function allowDividerDrop(bar, axis, path) {
    let leaf = path + 'b';
    const first = () => { let q = leaf; for (;;) { const nd = nodeAt(layout.root, q); if (!nd) return null; if (!nd.axis) return q; q += 'a'; } };
    bar.ondragover = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault(); ev.stopPropagation();
      ev.dataTransfer.dropEffect = 'move';
      clearDropMarker();
      dropMarker = bar; bar.dataset.drop = 'between';
    };
    bar.ondragleave = () => { if (dropMarker === bar) clearDropMarker(); };
    bar.ondrop = (ev) => {
      if (!draggedTab) return;
      ev.preventDefault(); ev.stopPropagation();
      const { path: from, index: tab } = draggedTab;
      endDrag();
      const to = first();
      if (to) apply({ type: 'dropTab', from, tab, to, axis, ratio: 0.5, side: 'before' });
    };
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

  // Click on the active tab folds / unfolds its area; Ctrl/Cmd+click folds every other area (or unfolds them all when they are already folded).
  function toggleFold(path, ev) {
    const a = nodeAt(layout.root, path);
    if (!(ev?.ctrlKey || ev?.metaKey)) { apply({ type: 'setCollapsed', area: path, collapsed: !a.collapsed }); return; }
    const others = areaPaths(layout.root).filter((p) => p !== path);
    const foldAll = others.some((p) => !nodeAt(layout.root, p).collapsed);
    for (const p of others) apply({ type: 'setCollapsed', area: p, collapsed: foldAll });
    if (a.collapsed) apply({ type: 'setCollapsed', area: path, collapsed: false });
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
      t.title = title(kind);
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      const activate = (index) => {
        if (apply({ type: 'activate', area: path, index })) {
          tabButtons.get(path)?.[index]?.focus();
        }
      };
      // the selected tab folds its area (no separate fold button); another tab only selects. A folded strip opens on any click (box listener).
      // (the fold waits 250ms so a double-click on the tab, which maximizes, does not fold and unfold first; Ctrl+click is immediate)
      t.onclick = () => { if (!(active && !a.collapsed)) activate(i); }; // 0.26.0: the selected tab no longer folds (a stray click on the title closed panels); the ▾ box at the start of the row does
      t.onkeydown = (ev) => {
        if (ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey)) { // keyboard way to the tab menu
          ev.preventDefault?.(); const r = t.getBoundingClientRect(); openTabMenu(path, i, r.left, r.bottom); return;
        }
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
      t.oncontextmenu = (ev) => { ev.preventDefault?.(); openTabMenu(path, i, ev.clientX, ev.clientY); };
      t.ondblclick = () => { clearTimeout(foldTimer); setMaximized(maximized === path ? null : path); onMaximize(maximized); }; // double-click a tab: maximize / restore its area
      t.onauxclick = (ev) => { if (ev.button === 1) { ev.preventDefault?.(); apply({ type: 'closeTab', area: path, index: i }); } }; // middle click closes (like a browser)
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
    if (!a.collapsed) { // the only fold control of an open area: a 24px box around ▾ at the start of the tab row (a folded strip opens on any click)
      const f = el('button', 'uw-fold'); f.type = 'button'; f.dataset.testid = 'uw-fold'; f.textContent = '\u25be';
      const tip = L('折りたたむ（Ctrl+クリックで他をすべて畳む）', 'Fold (Ctrl+click folds all others)'); f.title = tip; f.setAttribute('aria-label', tip); f.setAttribute('aria-expanded', 'true');
      f.onclick = (ev) => toggleFold(path, ev);
      tabs.append(f);
    }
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
      node.title = L(ja, en);
      node.setAttribute('aria-label', L(ja, en));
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
      menu.append(option(L(placeholderJa, placeholderEn), ''));
      menu.onchange = () => {
        const value = menu.value;
        menu.value = '';
        if (value) onSelect(value);
      };
      return menu;
    };

    // Add a panel beside this area: first the direction (right / left / below / above), then which kind goes in.
    const DIRS = [
      ['h', 'after', '◨', '右にパネルを追加', 'Add panel right'],
      ['h', 'before', '◧', '左にパネルを追加', 'Add panel left'],
      ['v', 'after', '⬓', '下にパネルを追加', 'Add panel below'],
      ['v', 'before', '⬒', '上にパネルを追加', 'Add panel above'],
    ];
    const cls = (ax, side) => `uw-split-${ax}${side === 'before' ? '-before' : ''}`;
    const addRows = (into) => {
      let axis = 'h', side = 'after';
      const dirButtons = [];
      const DIRNAME = { right: ['右', 'on the right'], left: ['左', 'on the left'], top: ['上', 'above'], bottom: ['下', 'below'] };
      const kindPick = picker('uw-add', 'どのパネルを追加する？', 'Which panel?', (kind) => apply(side === 'before'
        ? { type: 'split', area: path, axis, ratio: 0.5, kind, side }
        : { type: 'split', area: path, axis, ratio: 0.5, kind }));
      const inUse = (kind) => areaPaths(layout.root).some((q) => nodeAt(layout.root, q).tabs.some((t) => kindOf(t) === kind));
      for (const kind of kinds) {
        const def = registry.find((d) => d.kind === kind) || {};
        const full = def.maxInstances === 1 && inUse(kind);
        const o = option(full ? L(`${title(kind)}（すでに開いています）`, `${title(kind)} (already open)`) : title(kind), kind);
        if (full) o.disabled = true;
        kindPick.append(o);
      }
      kindPick.hidden = true;
      // one row: the label, then 4 arrow buttons (right, left, below, above); pick a direction, then the panel type
      const r = el('div', 'uw-row uw-adddirs');
      r.append(el('span', 'uw-ico', '\uff0b'), el('span', 'uw-adddirs-label', L('パネルを追加', 'Add panel')));
      for (const [ax, sd, icon, ja, en] of DIRS) {
        const b = el('button', `${cls(ax, sd)} uw-act uw-dir`);
        // a small box with the side where the new panel goes filled in (drawn in CSS, so it looks the same on every font)
        const dirName = ax === 'h' ? (sd === 'before' ? 'left' : 'right') : (sd === 'before' ? 'top' : 'bottom');
        b.dataset.dir = dirName;
        b.append(el('span', `uw-dirico uw-dirico-${dirName}`));
        b.type = 'button';
        named(b, ja, en);
        b.disabled = kinds.length === 0;
        b.setAttribute('aria-pressed', 'false');
        dirButtons.push(b);
        b.onclick = () => {
          axis = ax; side = sd; kindPick.hidden = false; kindPick.focus?.();
          for (const x of dirButtons) { const on = x === b; x.setAttribute('aria-pressed', String(on)); x.className = x.className.replace(' uw-dir-on', '') + (on ? ' uw-dir-on' : ''); }
          const first = kindPick.children?.[0];
          if (first) first.textContent = L(`${DIRNAME[dirName][0]}に追加するパネルは？`, `Panel to add ${DIRNAME[dirName][1]}?`);
          kindPick.showPick?.(L(`${DIRNAME[dirName][0]}に追加するパネルは？`, `Panel to add ${DIRNAME[dirName][1]}?`));
        };
        r.append(b);
      }
      into.append(r);
      // 0.28.0: the list of panels is drawn here (not the system popup) so every row carries the same monochrome icon as the panel header, in the header's title type.
      // The native <select> stays in the DOM as the one source of truth (value, onchange) but is not shown.
      const pickRow = el('div', 'uw-row uw-pick');
      const pickBtn = el('button', 'uw-addpick uw-act'); pickBtn.type = 'button'; pickBtn.hidden = true; pickBtn.setAttribute('aria-haspopup', 'listbox'); pickBtn.setAttribute('aria-expanded', 'false');
      const pickLabel = el('span', 'uw-addpick-label', L('どのパネルを追加する？', 'Which panel?')); pickBtn.append(pickLabel, el('span', 'uw-ctl-caret', '\u25be'));
      const pickList = el('div', 'uw-addpick-list'); pickList.setAttribute('role', 'listbox'); pickList.hidden = true;
      kindPick.setAttribute('aria-hidden', 'true'); kindPick.tabIndex = -1;
      const closePick = () => { pickList.hidden = true; pickBtn.setAttribute('aria-expanded', 'false'); };
      const openPick = () => {
        pickList.textContent = '';
        for (const kind of kinds) {
          const def = registry.find((d) => d.kind === kind) || {};
          const full = def.maxInstances === 1 && inUse(kind);
          const it = el('button', 'uw-addpick-opt' + (full ? ' uw-addpick-full' : '')); it.type = 'button'; it.setAttribute('role', 'option'); it.dataset.value = kind;
          const ico = el('span', 'uw-ico', iconOf(kind)); ico.setAttribute('aria-hidden', 'true');
          it.append(ico, el('span', 'uw-addpick-title', full ? L(`${title(kind)}（すでに開いています）`, `${title(kind)} (already open)`) : title(kind)));
          if (full) { it.disabled = true; it.setAttribute('aria-disabled', 'true'); }
          else it.onclick = () => { closePick(); kindPick.value = kind; kindPick.onchange(); };
          pickList.append(it);
        }
        pickList.hidden = false; pickBtn.setAttribute('aria-expanded', 'true');
      };
      pickBtn.onclick = () => { if (pickList.hidden) openPick(); else closePick(); };
      kindPick.onfocus = () => pickBtn.focus?.();
      kindPick.showPick = (text) => { pickBtn.hidden = false; pickLabel.textContent = text; closePick(); };
      pickRow.append(kindPick, pickBtn);
      into.append(pickRow);
      into.append(pickList);
    };
    // Take the shown tab out of a multi-tab area into its own area (the way back after a Join).
    const OUT = [
      ['h', 'after', '\u25e8', 'このタブを右へ分けて出す', 'Move this tab out to the right'],
      ['h', 'before', '\u25e7', 'このタブを左へ分けて出す', 'Move this tab out to the left'],
      ['v', 'after', '\u2b13', 'このタブを下へ分けて出す', 'Move this tab out below'],
      ['v', 'before', '\u2b12', 'このタブを上へ分けて出す', 'Move this tab out above'],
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
      controls.append(el('div', 'uw-head', L('パネルの種類', 'Panel type')));
      const current = kindOf(a.tabs[a.active]);
      const where = (kind) => areaPaths(layout.root).find((q) => q !== path && nodeAt(layout.root, q).tabs.some((t) => kindOf(t) === kind));
      for (const kind of kinds.length ? registry.map((d) => d.kind) : []) {
        const r = row(iconOf(kind));
        const b = el('button', 'uw-kindrow uw-act');
        b.type = 'button';
        b.dataset.kind = kind;
        b.append(el('span', 'uw-ja', titleJa(kind)), el('span', 'uw-en', titleEn(kind)));
        const op = { type: 'setKind', area: path, index: a.active, kind };
        const allowed = kind === current || (core.canLayoutOp ? core.canLayoutOp({ layout, registry, op }) : true);
        let note = '';
        let run = op;
        if (kind === current) b.setAttribute('aria-current', 'true');
        else if (!allowed) {
          // a kind that may exist only once and is already shown cannot be chosen: close it first (panels move by dragging tabs)
          const other = where(kind);
          if (other) note = L('使用中（どこかで閉じると選べます）', 'In use: close it first');
          else note = L('このパネルは必要数が決まっていて変えられません', 'Required, cannot change');
        }
        const refused = !allowed && run === op;
        b.disabled = refused;
        if (note) { b.append(el('span', 'uw-why', note)); b.title = note; }
        b.onclick = () => apply(run);
        r.append(b);
        controls.append(r);
      }
    } else {
    addRows(controls);
    splitOutRows(controls);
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
    if (paths.length > 1 || maximized !== null) {
      const r = row(maximized === path ? '\u2922' : '\u2921');
      const b = el('button', 'uw-maximize uw-act'); b.type = 'button';
      const [ja, en] = maximized === path ? ['元の大きさに戻す', 'Restore'] : ['最大化', 'Maximize'];
      b.append(el('span', 'uw-ja', ja), el('span', 'uw-en', en)); named(b, ja, en);
      b.setAttribute('aria-pressed', String(maximized === path));
      b.onclick = () => { setMaximized(maximized === path ? null : path); onMaximize(maximized); };
      r.append(b); controls.append(r);
    }
    const col = a.collapsed
      ? action('uw-collapse', '\u25b8', '開く', 'Expand', { type: 'setCollapsed', area: path, collapsed: false })
      : action('uw-collapse', '\u25be', '折りたたむ', 'Collapse', { type: 'setCollapsed', area: path, collapsed: true });
    col.b.setAttribute('aria-expanded', String(!a.collapsed));
    controls.append(col.r);
    // a way back after folding many areas (Ctrl+click on a tab folds all the others): open every folded area at once
    if (paths.some((q) => nodeAt(layout.root, q).collapsed)) {
      const r = row('\u25b8\u25b8');
      const b = el('button', 'uw-expand-all uw-act'); b.type = 'button';
      b.append(el('span', 'uw-ja', 'すべて開く'), el('span', 'uw-en', 'Expand all')); named(b, 'すべて開く', 'Expand all');
      b.onclick = () => { for (const q of areaPaths(layout.root)) if (nodeAt(layout.root, q).collapsed) apply({ type: 'setCollapsed', area: q, collapsed: false }); };
      r.append(b); controls.append(r);
    }
    {
      const closeOp = { type: 'close', area: path };
      const c = action('uw-close', '\u2715', 'このパネルを閉じる', 'Close this panel', closeOp);
      if (core.canLayoutOp && !core.canLayoutOp({ layout, registry, op: closeOp })) {
        const k = title(kindOf(a.tabs[a.active]));
        const why = L(`「${k}」は必要なので閉じられません`, `"${k}" is required, so it cannot be closed`);
        c.b.disabled = true; c.b.title = why; c.b.append(el('span', 'uw-why', why));
      }
      controls.append(c.r);
    }
    for (const item of extraItems) {
      if (typeof item.when === 'function' && !item.when(path, a)) continue; // a host action that only some areas offer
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

  // Corner handle (bottom-right): drag inward to split this area there, drag into the neighbouring area to join it.
  const CORNER_MIN = 24;
  function drawCorner(a, path, box, paths, kinds) {
    const h = el('div', 'uw-corner');
    h.title = L('角をドラッグ: 内側へ＝分割、隣の領域へ＝結合', 'Drag the corner: inward = split, into the neighbour = join');
    h.setAttribute('aria-hidden', 'true');
    h.onpointerdown = (ev) => {
      ev.preventDefault?.(); ev.stopPropagation?.();
      try { h.setPointerCapture?.(ev.pointerId); } catch {}
      const x0 = ev.clientX, y0 = ev.clientY;
      const up = (e) => {
        doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', up);
        const dx = e.clientX - x0, dy = e.clientY - y0;
        const sibling = path ? path.slice(0, -1) + (path.endsWith('a') ? 'b' : 'a') : null;
        const sibEl = sibling && paths.includes(sibling) ? areaEls.get(sibling) : null;
        if (sibEl) {
          const sr = sibEl.getBoundingClientRect();
          if (e.clientX >= sr.left && e.clientX <= sr.right && e.clientY >= sr.top && e.clientY <= sr.bottom) {
            apply({ type: 'join', keep: path, remove: sibling });
            return;
          }
        }
        if (Math.max(Math.abs(dx), Math.abs(dy)) < CORNER_MIN || (dx > 0 && dy > 0)) return;
        const r = box.getBoundingClientRect();
        const axis = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
        const ratio = axis === 'h' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
        // the new area gets the same kind when the core allows it, else the first kind it allows
        const want = kindOf(a.tabs[a.active]);
        const order = [want, ...kinds.filter((k) => k !== want)];
        for (const kind of order) {
          if (!kinds.includes(kind)) continue;
          const op = { type: 'split', area: path, axis, ratio: Math.min(0.95, Math.max(0.05, ratio)), kind };
          if (!core.canLayoutOp || core.canLayoutOp({ layout, registry, op })) { apply(op); return; }
        }
      };
      doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', up);
    };
    return h;
  }

  function drawArea(a, path, wanted, paths, kinds) {
    const box = el('div', 'uw-area' + (path === maximized ? ' uw-max' : '')); box.dataset.path = path;
    if (a.collapsed) box.dataset.collapsed = 'true';
    const parentNode = path ? nodeAt(layout.root, path.slice(0, -1)) : null;
    const foldV = Boolean(a.collapsed && foldDir === 'auto' && parentNode && parentNode.axis === 'h');
    if (a.collapsed) box.dataset.fold = foldV ? 'v' : 'h'; // a folded area is a thin strip either way: 'v' = a column (beside another area), 'h' = a row (above / below one). Both behave the same.
    allowAreaDrop(box, path, a);
    const bar = el('div', 'uw-tabs');
    // (the empty part of the tab row is not a drag handle: tabs move by dragging the tab itself)
    // (fold / unfold: click the selected tab. The old double-click on the empty row is gone: one way, not two.)
    const pa = { inline: el('div', 'uw-pa-inline'), note: el('span', 'uw-tab-note') };
    pa.note.hidden = true;
    // Blender-style header scrolling: wheel (or Shift/Ctrl + wheel) over the buttons slides only them sideways
    pa.inline.onwheel = (ev) => {
      if (pa.inline.scrollWidth <= pa.inline.clientWidth) return; // everything fits: leave the wheel alone
      const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      pa.inline.scrollLeft += d;
      ev.preventDefault?.();
    };
    pa.inline.onscroll = () => fadeActions(pa.inline);
    actionHosts.set(path, pa);
    // the panel-type menu only shows when there is another type to pick (every single-instance type already open = nothing to choose)
    const inUseKind = (kind) => paths.some((q) => nodeAt(layout.root, q).tabs.some((t) => kindOf(t) === kind));
    const canSwapKind = a.tabs.length > 0 && kinds.some((k) => k !== kindOf(a.tabs[a.active]) && !((registry.find((d) => d.kind === k) || {}).maxInstances === 1 && inUseKind(k)));
    const tabList = drawTabs(a, path); tabList.append(pa.note); // a note (version, revision …) sits right after the tabs, inside the scrolling list
    bar.append(...(canSwapKind ? [drawControls(a, path, paths, kinds, 'header')] : []), tabList, pa.inline, drawControls(a, path, paths, kinds));
    // a vertically folded strip: a click on it opens the area again
    // (a click anywhere on the strip does, column or row: the whole strip is the target, not only the title; the fold button has its own handler)
    if (a.collapsed) box.addEventListener('click', (ev) => { const t = ev.target; if (t && t.closest && t.closest('button, select, summary, input, a') && !t.closest('.uw-tab')) return; stripOpenAt = performance.now(); apply({ type: 'setCollapsed', area: path, collapsed: false }); });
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
      const mounted = visible ? content(path, tab) : mountedFor(key, kindOf(tab));
      if (!mounted) continue;
      mounted.body.style.display = visible ? '' : 'none';
      body.append(mounted.body);
    }
    box.append(bar, body);
    areaEls.set(path, box);
    fillActions(path);
    fadeActions(pa.inline);
    areaRO?.observe?.(box); areaRO?.observe?.(pa.inline);
    if (!a.collapsed) box.append(drawCorner(a, path, box, paths, kinds));
    return box;
  }

  // Smallest size (px) of a subtree along an axis: the registry minSize of its panels, at least enough for a tab row and the menu buttons.
  const MIN_PX = 96, MIN_PX_H = 48; // floors: wide 96 as before; high 48 (0.20.0: was 96, which kept a short area such as a Header from shrinking back) -- the panels' registry minSize decides above that
  function minAlong(node, axis) {
    if (!node.axis) {
      let m = axis === 'h' ? MIN_PX : MIN_PX_H;
      for (const t of node.tabs) {
        const d = registry.find((x) => x.kind === kindOf(t));
        const v = d?.minSize?.[axis === 'h' ? 'w' : 'h'];
        if (typeof v === 'number' && v > m) m = v;
      }
      return m;
    }
    const x = minAlong(node.a, axis), y = minAlong(node.b, axis);
    return node.axis === axis ? x + y : Math.max(x, y);
  }

  function drawNode(n, path, wanted, paths, kinds) {
    if (!n.axis) return drawArea(n, path, wanted, paths, kinds);
    const wrap = el('div', 'uw-split ' + (n.axis === 'h' ? 'uw-flow-h' : 'uw-flow-v'));
    wrap.style.display = 'flex'; wrap.style.flexDirection = n.axis === 'h' ? 'row' : 'column';
    const a = drawNode(n.a, path + 'a', wanted, paths, kinds);
    const b = drawNode(n.b, path + 'b', wanted, paths, kinds);
    // a folded area shrinks to its tab row (its height, or its width in a side-by-side split); the other side takes the rest
    // (a whole group of folded areas, e.g. two folded panels stacked in one column, shrinks too instead of leaving an empty gap)
    const allFolded = (node) => (node.axis ? allFolded(node.a) && allFolded(node.b) : Boolean(node.collapsed));
    const flexOf = (node, share) => (allFolded(node) ? '0 0 auto' : `${share} 1 0`);
    // a registry `fixed: true` panel (a Header) keeps its size when its neighbours fold: it never takes the space they leave
    // (the folded strips sit right under it and the rest stays empty), instead of growing to fill the window
    const allFixed = (node) => (node.axis ? allFixed(node.a) && allFixed(node.b) : node.tabs.length > 0 && node.tabs.every((t) => registry.find((x) => x.kind === kindOf(t))?.fixed === true));
    const keepRest = (node, share) => (allFixed(node) ? `0 0 ${share * 100}%` : '1 1 0');
    a.style.flex = allFolded(n.b) && !allFolded(n.a) ? keepRest(n.a, n.ratio) : flexOf(n.a, n.ratio);
    b.style.flex = allFolded(n.a) && !allFolded(n.b) ? keepRest(n.b, 1 - n.ratio) : flexOf(n.b, 1 - n.ratio);
    // a pinned area (see apply) keeps its size while the room around it changes because another area folded: the other side takes the rest
    if (pins && !allFolded(n.a) && !allFolded(n.b)) {
      const pa = !n.a.axis && pins.get(path + 'a'), pb = !n.b.axis && pins.get(path + 'b');
      const px = (v) => (n.axis === 'h' ? v.w : v.h);
      if (pa && !pb) { a.style.flex = `0 0 ${px(pa)}px`; b.style.flex = '1 1 0'; }
      else if (pb && !pa) { b.style.flex = `0 0 ${px(pb)}px`; a.style.flex = '1 1 0'; }
    }
    const bar = el('div', 'uw-divider ' + n.axis); bar.dataset.path = path;
    allowDividerDrop(bar, n.axis, path);
    // double-click: back to an even split (the way Blender / VS Code reset a divider)
    bar.ondblclick = () => { if (Math.abs(n.ratio - 0.5) > 0.001) apply({ type: 'resize', split: path, ratio: 0.5 }); };
    bar.onpointerdown = (ev) => {
      if (allFolded(n.a) || allFolded(n.b)) return; // a folded side stays folded: nothing to resize
      try { bar.setPointerCapture?.(ev.pointerId); } catch {}
      ev.preventDefault?.();
      const r = wrap.getBoundingClientRect();
      // Shift: the other dividers of the same direction that line up with this one (within 3px) move with it.
      const along = (x) => (n.axis === 'h' ? x.getBoundingClientRect().left : x.getBoundingClientRect().top);
      const here = along(bar);
      const aligned = [];
      for (const other of root.querySelectorAll?.(`.uw-divider.${n.axis}`) || []) {
        if (other === bar || Math.abs(along(other) - here) > 3 || !other.dataset.path || !other.parentNode) continue;
        const nn = nodeAt(layout.root, other.dataset.path);
        if (nn && nn.axis === n.axis) aligned.push({ bar: other, node: nn, wrap: other.parentNode, a: other.parentNode.children[0], b: other.parentNode.children[2] });
      }
      const place = (t, raw) => { // -> ratio for one divider
        const wr = t.wrap.getBoundingClientRect();
        const size = n.axis === 'h' ? wr.width : wr.height;
        const q = n.axis === 'h' ? ratioFromDrag(raw, wr.left, wr.width) : ratioFromDrag(raw, wr.top, wr.height);
        return clampRatio(q, size, minAlong(t.node.a, n.axis), minAlong(t.node.b, n.axis));
      };
      const move = (e) => {
        const size = n.axis === 'h' ? r.width : r.height;
        const raw = n.axis === 'h' ? ratioFromDrag(e.clientX, r.left, r.width) : ratioFromDrag(e.clientY, r.top, r.height);
        let ratio = clampRatio(raw, size, minAlong(n.a, n.axis), minAlong(n.b, n.axis));
        // Ctrl (Cmd): snap to a round split (1/4, 1/3, 1/2, 2/3, 3/4) when close
        if (e.ctrlKey || e.metaKey) ratio = snapRatio(ratio);
        a.style.flex = `${ratio} 1 0`; b.style.flex = `${1 - ratio} 1 0`; bar._ratio = ratio;
        for (const t of aligned) {
          if (e.shiftKey) { const q = place(t, n.axis === 'h' ? r.left + ratio * r.width : r.top + ratio * r.height); t.ratio = q; t.a.style.flex = `${q} 1 0`; t.b.style.flex = `${1 - q} 1 0`; }
          else if (t.ratio != null) { t.ratio = null; const q = t.node.ratio; t.a.style.flex = `${q} 1 0`; t.b.style.flex = `${1 - q} 1 0`; }
        }
      };
      const up = () => { doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', up); for (const t of aligned) if (t.ratio != null) apply({ type: 'resize', split: t.bar.dataset.path, ratio: t.ratio });
        if (bar._ratio != null) apply({ type: 'resize', split: path, ratio: bar._ratio }); };
      doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', up);
    };
    if (maximized && maximized.startsWith(path)) {
      // an area is maximized somewhere below: hide the branch that does not hold it (it stays mounted), the other fills the split
      const inA = maximized.startsWith(path + 'a');
      const [keep, hide] = inA ? [a, b] : [b, a];
      hide.style.display = 'none'; bar.style.display = 'none'; keep.style.flex = '1 1 auto';
    }
    wrap.append(a, bar, b);
    return wrap;
  }

  function draw() {
    endDrag();
    closeTabMenu();
    actionHosts.clear();
    areaRO?.disconnect?.();
    if (typeof doc.defaultView?.ResizeObserver === 'function') areaRO = new doc.defaultView.ResizeObserver((entries) => { for (const e of entries) { const w = e.contentRect?.width; if (w !== undefined && e.target.classList?.contains('uw-area')) { const nar = e.target.classList.contains('uw-narrow');
          // the fold button yields to the tab names: hide it under 176px, or as soon as a tab name would be clipped (and bring it back once there is clearly room)
          const clipped = !nar && [...e.target.querySelectorAll('.uw-tab')].some((t) => t.scrollWidth > t.clientWidth + 1);
          if (w < 176 || clipped) { if (!nar) e.target.dataset.narrowAt = String(Math.round(w)); e.target.classList.add('uw-narrow'); }
          else if (nar && w > Math.max(200, Number(e.target.dataset.narrowAt || 0) + 40)) e.target.classList.remove('uw-narrow'); } const h = actionHosts.get(e.target.dataset?.path ?? e.target.closest?.('.uw-area')?.dataset?.path); if (h) fadeActions(h.inline); } });
    tabButtons.clear();
    areaEls.clear();
    menus = [];
    const wanted = new Set();
    if (maximized !== null && !areaPaths(layout.root).includes(maximized)) maximized = null;
    root.classList?.toggle('uw-has-max', maximized !== null);
    const tree = drawNode(layout.root, '', wanted, areaPaths(layout.root), core.kinds(registry, context));
    for (const [key, m] of live) if (!wanted.has(key)) { m.dispose(); live.delete(key); }
    root.textContent = '';
    root.append(tree, trail);
  }
  // Tab menu (right click, or the menu key / Shift+F10 on a tab): close, close others, close to the right, change type,
  // move this tab out beside its area, maximize. What the core refuses is greyed with the reason.
  // --- panel actions (see the header comment) ---
  const actionHosts = new Map(); // area path -> { inline }
  let areaRO = null;
  // faint fade on the side(s) where buttons are hidden
  function fadeActions(inline) {
    const max = inline.scrollWidth - inline.clientWidth, x = inline.scrollLeft;
    inline.classList?.toggle('uw-fade-start', max > 1 && x > 1);
    inline.classList?.toggle('uw-fade-end', max > 1 && x < max - 1);
  }
  function fillActions(path) {
    const h = actionHosts.get(path);
    if (!h) return;
    h.inline.textContent = '';
    if (h.note) { h.note.textContent = ''; h.note.hidden = true; }
    h.inline.hidden = true; // no actions: no column at all (no margin, no gap), so narrow headers keep their old width
    const a = nodeAt(layout.root, path);
    const tab = a && a.tabs[a.active];
    const def = tab !== undefined ? panels.get(kindOf(tab)) : undefined;
    if (!def) return;
    const ctx = { kind: kindOf(tab), area: path, tabId: typeof tab === 'string' ? null : tab.id };
    // tabNote(ctx) -> string: a short monospaced text right after the tabs (an app's version / revision). tabNoteChars reserves its width (ch), so a changing text never moves the tabs.
    if (h.note && typeof def.tabNote === 'function') { let t = ''; try { t = String(def.tabNote(ctx) ?? ''); } catch { t = ''; } if (t) { h.note.textContent = t; h.note.title = t; h.note.hidden = false; const n = Number(def.tabNoteChars); h.note.style.inlineSize = n > 0 ? `${n}ch` : ''; } }
    if (typeof def.actions !== 'function') return;
    let list = [];
    try { list = def.actions(ctx) || []; } catch { list = []; }
    for (const act of list) {
      const name = L(act.ja, act.en);
      const why = act.disabled ? (act.why || '') : '';
      const tip = why ? `${name} \u2014 ${why}` : name;
      const go = () => { act.run(ctx); refreshPanelActions(); };
      const b = el('button', `uw-pa uw-pa-${act.id}`, act.icon); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', tip);
      if (act.pressed !== undefined) b.setAttribute('aria-pressed', String(Boolean(act.pressed)));
      if (act.disabled) b.disabled = true; else b.onclick = go;
      h.inline.append(b);
    }
    h.inline.hidden = !h.inline.children.length;
  }
  function refreshPanelActions() { for (const path of actionHosts.keys()) fillActions(path); for (const h of actionHosts.values()) fadeActions(h.inline); }
  let tabMenu = null;
  function closeTabMenu() { if (tabMenu) { tabMenu.remove?.(); tabMenu = null; } }
  function openTabMenu(path, index, x, y) {
    closeTabMenu(); closeMenus();
    const a = nodeAt(layout.root, path);
    if (!a || !a.tabs[index]) return;
    const tab = a.tabs[index], kind = kindOf(tab);
    const menu = el('div', 'uw-tabmenu'); menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', `${title(kind)}`);
    const item = (cls, ja, en, run, why) => {
      const b = el('button', 'uw-tabmenu-item ' + cls); b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.append(el('span', 'uw-ja', ja), el('span', 'uw-en', en));
      if (why) { b.disabled = true; b.append(el('span', 'uw-why', why)); } else b.onclick = () => { closeTabMenu(); run(); };
      menu.append(b); return b;
    };
    const head = (ja, en) => menu.append(el('div', 'uw-tabmenu-head', L(ja, en)));
    const can = (op) => !core.canLayoutOp || core.canLayoutOp({ layout, registry, op });
    const closeOp = { type: 'closeTab', area: path, index };
    item('uw-tm-close', 'このタブを閉じる', 'Close tab', () => apply(closeOp), can(closeOp) ? null : L(`「${title(kind)}」は必要なので閉じられません`, `"${title(kind)}" is required`));
    {
      const dup = { type: 'addTab', area: path, kind };
      item('uw-tm-dup', 'このタブを複製', 'Duplicate tab', () => apply(dup), can(dup) ? null : L(`「${title(kind)}」は 1 つしか持てません`, `Only one "${title(kind)}" is allowed`));
      item('uw-tm-reopen', '閉じたタブを開き直す', 'Reopen closed tab', () => reopenClosedTab(), closed.length ? null : L('閉じたタブがありません', 'No closed tab'));
    }
    const n = a.tabs.length;
    if (n > 1) {
      // remove the other tabs one by one (indices shift, so track where the kept tab is); whatever the core refuses stays
      const closeMany = (pick) => {
        let keep = index;
        const order = [...a.tabs.keys()].filter((j) => j !== index && pick(j)).sort((p, q) => q - p);
        for (const j of order) if (apply({ type: 'closeTab', area: path, index: j }) && j < keep) keep -= 1;
      };
      item('uw-tm-others', 'ほかのタブを閉じる', 'Close other tabs', () => closeMany(() => true));
      item('uw-tm-right', '右側のタブを閉じる', 'Close tabs to the right', () => closeMany((j) => j > index), index === n - 1 ? L('右にタブがありません', 'No tab to the right') : null);
    }
    const others = core.kinds(registry, context).filter((k) => k !== kind);
    if (others.length) {
      head('種類を変える', 'Change type');
      for (const k of others) {
        const op = { type: 'setKind', area: path, index, kind: k };
        const ok = can(op);
        item('uw-tm-kind', titleJa(k), titleEn(k), () => apply(op), ok ? null : L(`「${title(k)}」にはできません（使用中か必要）`, 'Not possible (in use or required)'));
      }
    }
    if (n > 1) {
      head('このタブを分けて表示', 'Move this tab out beside');
      for (const [ax, sd, ja, en] of [['h', 'after', '右へ', 'to the right'], ['h', 'before', '左へ', 'to the left'], ['v', 'after', '下へ', 'below'], ['v', 'before', '上へ', 'above']]) {
        const op = { type: 'splitTab', area: path, index, axis: ax, ratio: 0.5, ...(sd === 'before' ? { side: sd } : {}) };
        item('uw-tm-out', ja, en, () => apply(op), can(op) ? null : L('分けられません', 'Not possible'));
      }
    }
    if (areaPaths(layout.root).length > 1 || maximized !== null) {
      menu.append(el('div', 'uw-tabmenu-sep'));
      item('uw-tm-max', maximized === path ? '元の大きさに戻す' : '最大化', maximized === path ? 'Restore' : 'Maximize', () => { setMaximized(maximized === path ? null : path); onMaximize(maximized); });
    }
    root.append(menu); tabMenu = menu;
    const win = doc.defaultView, pad = 4;
    menu.style.position = 'fixed';
    if (win) {
      menu.style.maxHeight = `${win.innerHeight - pad * 2}px`; menu.style.overflowY = 'auto';
      const m = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(pad, Math.min(x, win.innerWidth - m.width - pad))}px`;
      menu.style.top = `${Math.max(pad, Math.min(y, win.innerHeight - m.height - pad))}px`;
    } else { menu.style.left = `${x}px`; menu.style.top = `${y}px`; }
    menu.querySelector?.('button:not(:disabled)')?.focus?.();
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
  const onDocPointer = (ev) => { if (!ev.target?.closest?.('.uw-more')) closeMenus(); if (tabMenu && !ev.target?.closest?.('.uw-tabmenu')) closeTabMenu(); };
  const onDocKey = (ev) => {
    if (ev.key === 'Escape' && tabMenu) { closeTabMenu(); return; }
    if (ev.key !== 'Escape') return;
    const open = menus.find((m) => m.open);
    if (!open) return;
    closeMenus();
    open.children[0]?.focus?.();
  };
  doc.addEventListener?.('pointerdown', onDocPointer, true);
  doc.addEventListener?.('keydown', onDocKey);
  function setLang(next) {
    if (!LANGS.includes(next) || next === lang) return;
    lang = next; root.setAttribute('data-uw-lang', lang);
    draw();
  }
  function destroy() {
    doc.removeEventListener?.('pointerdown', onDocPointer, true);
    doc.removeEventListener?.('keydown', onDocKey);
    ro?.disconnect?.();
    areaRO?.disconnect?.();
    endDrag();
    tabButtons.clear();
    for (const m of live.values()) m.dispose();
    live.clear();
    root.textContent = '';
  }
  draw();
  // Reopen the most recently closed tab (into the area it came from if that still exists, else the first area).
  function reopenClosedTab() {
    while (closed.length) {
      const c = closed.pop();
      const paths = areaPaths(layout.root);
      const to = paths.includes(c.area) ? c.area : paths[0];
      if (apply({ type: 'addTab', area: to, kind: c.kind })) return true;
    }
    return false;
  }
  function setMaximized(p) { maximized = p && areaPaths(layout.root).includes(p) ? p : null; draw(); }
  // narrow window: stacked, scrolling (the class only changes when the width crosses the line)
  const NARROW_PX = 640;
  const fit = () => { const w = root.clientWidth; if (w) root.classList?.toggle('uw-narrow', w < NARROW_PX); };
  let ro;
  if (typeof doc.defaultView?.ResizeObserver === 'function') { ro = new doc.defaultView.ResizeObserver(fit); ro.observe(root); }
  fit();
  return { get layout() { return layout; }, get lang() { return lang; }, setLang, get maximized() { return maximized; }, setMaximized, get foldDir() { return foldDir; }, setFoldDir, get foldTrail() { return foldTrail; }, setFoldTrail, reopenClosedTab, refreshPanelActions,
    /** Panel Undo / Redo (layout only; the host's own Undo is separate). Return true when something changed. */
    undoLayout: () => stepHistory(past, future, 'undoLayout'),
    redoLayout: () => stepHistory(future, past, 'redoLayout'),
    get canUndoLayout() { return past.length > 0; },
    get canRedoLayout() { return future.length > 0; },
    get canReopenClosedTab() { return closed.length > 0; },
    setLayout(l) { const prev = layout; layout = l; if (prev !== l) remember(prev); draw(); }, destroy };
}
