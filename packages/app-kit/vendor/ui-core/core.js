// ui-core wasm wrapper (app-neutral). Every call sends one JSON value and gets one JSON value back.
// Usage: const core = await loadCore(bytes); core.layoutOp({layout, registry, op}) ...
export async function loadCore(wasmBytes) {
  const wasm = (await WebAssembly.instantiate(wasmBytes, {})).instance.exports;
  const enc = new TextEncoder(), dec = new TextDecoder();
  function call(fn, obj) {
    const b = enc.encode(JSON.stringify(obj ?? ''));
    const p = wasm.ui_alloc(b.length);
    new Uint8Array(wasm.memory.buffer, p, b.length).set(b);
    const r = wasm[fn](p, b.length);
    const n = new DataView(wasm.memory.buffer).getUint32(r, true);
    const out = JSON.parse(dec.decode(new Uint8Array(wasm.memory.buffer, r + 4, n)));
    wasm.ui_free(r, n + 4);
    wasm.ui_free(p, b.length);
    if (!out.ok) throw new Error(out.error || `${fn} failed`);
    return out;
  }
  return {
    version: () => call('ui_version', '').version,
    /** -> new layout, or null when the operation is not allowed */
    layoutOp: (req) => call('ui_layout_op', req).layout ?? null,
    /** Would the operation be allowed? (a dry run: nothing is changed) */
    canLayoutOp: (req) => call('ui_layout_op', req).layout != null,
    isSingle: (registry, kind) => call('ui_layout_op', { layout: { version: 1, root: { tabs: [kind], active: 0, collapsed: false } }, registry, op: { type: 'isSingle', kind } }).result,
    /** Stored layout -> current version. Throws Error('too-new') for a newer version: keep the file as it is. */
    migrate: (input) => call('ui_migrate', { input }).layout,
    /**
     * The one way to read a stored layout: migrate, then validate.
     * -> { layout, issues, tooNew }. When tooNew is true the layout is the standard one for display only;
     * the app must NOT save it over the stored layout.
     */
    loadLayout: ({ input, registry, standard }) => {
      let migrated;
      try { migrated = call('ui_migrate', { input }).layout; }
      catch (e) {
        if (e.message === 'too-new') return { layout: standard, issues: ['too-new'], tooNew: true };
        migrated = input; // unknown version: validate resets it to the standard layout
      }
      const r = call('ui_validate', { input: migrated, registry, standard });
      return { layout: r.layout, issues: r.issues, tooNew: false };
    },
    /** Kinds whose poll is true now, in registry order (the add menu shows only these). */
    kinds: (registry, context = {}) => call('ui_kinds', { registry, context }).kinds,
    validate: (req) => { const r = call('ui_validate', req); return { layout: r.layout, issues: r.issues }; },
    prop: (req) => call('ui_prop', req).result,
    expr: (req) => call('ui_expr', req).result,
    keymap: (req) => { const r = call('ui_keymap', req); return { action: r.action, conflict: r.conflict }; },
    /** One Undo for the whole app: steps carry an owner; push/undo/redo return what the host must pass to owners. */
    historyNew: (capacity = 64) => call('ui_history_new', { capacity }).id,
    historyPush: (id, step) => call('ui_history_push', { id, ...step }).dropped,
    historyUndo: (id) => call('ui_history_undo', { id }),
    historyRedo: (id) => call('ui_history_redo', { id }),
    historyFail: (id, dir) => call('ui_history_fail', { id, dir }),
    historyRemoveOwner: (id, owner) => call('ui_history_remove_owner', { id, owner }),
    historyState: (id) => call('ui_history_state', { id }),
    historyFree: (id) => { call('ui_history_free', { id }); },
    operatorAvailable: (req) => call('ui_operator_available', req).ids,
    operatorFinish: (req) => call('ui_operator_finish', req),
    history: (req) => { const r = call('ui_history', req); return { steps: r.steps, cursor: r.cursor }; },
  };
}
