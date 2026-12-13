// Layout presets ("workspaces"): named layouts the user can save, switch between, rename, delete, export and import.
// App-neutral: it only stores layout JSON. Reading a stored layout back must go through core.loadLayout (migrate + validate).
// Storage is anything with getItem/setItem (localStorage, or a plain object wrapper); the built-in "standard" preset is never stored.

const clone = (x) => JSON.parse(JSON.stringify(x));

export function createPresets({ storage, key = 'uiweb.presets', standard, standardName = '標準 / Standard' }) {
  let state = { version: 1, presets: [], active: 'standard' };
  try {
    const raw = storage && storage.getItem(key);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.version === 1 && Array.isArray(s.presets)) state = { version: 1, presets: s.presets.filter((p) => p && p.id && p.name && p.layout), active: s.active || 'standard' };
    }
  } catch { /* unreadable storage: start empty, never throw */ }
  const persist = () => { try { storage && storage.setItem(key, JSON.stringify(state)); } catch { /* quota etc.: keep working in memory */ } };
  const uniqueName = (name) => {
    const base = String(name || '').trim() || '配置 / Layout';
    const taken = new Set([standardName, ...state.presets.map((p) => p.name)]);
    if (!taken.has(base)) return base;
    for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
  };
  let seq = 0;
  const newId = () => { for (;;) { const id = 'p' + Date.now().toString(36) + (seq++).toString(36); if (!state.presets.some((p) => p.id === id)) return id; } };
  const find = (id) => state.presets.find((p) => p.id === id);

  return {
    /** [{ id, name, builtin }] — the standard preset first. */
    list: () => [{ id: 'standard', name: standardName, builtin: true }, ...state.presets.map((p) => ({ id: p.id, name: p.name, builtin: false }))],
    get: (id) => (id === 'standard' ? clone(standard) : find(id) ? clone(find(id).layout) : null),
    active: () => (state.active === 'standard' || find(state.active) ? state.active : 'standard'),
    setActive(id) { if (id === 'standard' || find(id)) { state.active = id; persist(); } },
    /** Saves `layout` under a new (unique) name and makes it the active preset. -> id */
    save(name, layout) { const id = newId(); state.presets.push({ id, name: uniqueName(name), layout: clone(layout) }); state.active = id; persist(); return id; },
    /** Overwrites a stored preset with `layout` (the standard one cannot be changed). */
    update(id, layout) { const p = find(id); if (!p) return false; p.layout = clone(layout); persist(); return true; },
    rename(id, name) { const p = find(id); if (!p) return false; p.name = uniqueName(name === p.name ? name + '\u0000' : name).replace('\u0000', ''); persist(); return true; },
    remove(id) { const i = state.presets.findIndex((p) => p.id === id); if (i < 0) return false; state.presets.splice(i, 1); if (state.active === id) state.active = 'standard'; persist(); return true; },
    /** The stored presets as a JSON text (for a file). */
    exportJson: () => JSON.stringify({ kind: 'ui-web-layout-presets', version: 1, presets: state.presets.map((p) => ({ name: p.name, layout: p.layout })) }, null, 1),
    /** Adds the presets of an exported file (names made unique). -> number added; throws Error('bad-file') for anything else. */
    importJson(text) {
      let d;
      try { d = JSON.parse(text); } catch { throw new Error('bad-file'); }
      if (!d || d.kind !== 'ui-web-layout-presets' || d.version !== 1 || !Array.isArray(d.presets)) throw new Error('bad-file');
      let n = 0;
      for (const p of d.presets) if (p && typeof p.name === 'string' && p.layout && typeof p.layout === 'object') { state.presets.push({ id: newId(), name: uniqueName(p.name), layout: clone(p.layout) }); n++; }
      persist();
      return n;
    },
  };
}

/**
 * Remembers the current layout across reloads. load() -> the stored layout JSON or null (the host reads it back through
 * core.loadLayout); save(layout) stores it. Never throws (private mode, full storage): it just forgets.
 */
export function createAutosave({ storage, key = 'uiweb.layout' }) {
  return {
    load() { try { const r = storage && storage.getItem(key); return r ? JSON.parse(r) : null; } catch { return null; } },
    save(layout) { try { storage && storage.setItem(key, JSON.stringify(layout)); } catch { /* keep working */ } },
  };
}
