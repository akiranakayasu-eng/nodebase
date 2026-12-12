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
    isSingle: (registry, kind) => call('ui_layout_op', { layout: { version: 1, root: { tabs: [kind], active: 0, collapsed: false } }, registry, op: { type: 'isSingle', kind } }).result,
    validate: (req) => { const r = call('ui_validate', req); return { layout: r.layout, issues: r.issues }; },
    prop: (req) => call('ui_prop', req).result,
    expr: (req) => call('ui_expr', req).result,
    keymap: (req) => { const r = call('ui_keymap', req); return { action: r.action, conflict: r.conflict }; },
    history: (req) => { const r = call('ui_history', req); return { steps: r.steps, cursor: r.cursor }; },
  };
}
