// "Stop all" hooks: an app registers what Stop all must stop in ITS parts (a cue list, an output, a player), instead of the base knowing them.
// The Header's Stop all button and the Header panel's Stop all action both call runStopHooks() after telling the host to stop. Neutral: no app names.
const hooks = new Set<() => void>();
/** Register a function Stop all runs. Returns a function that removes it. Hooks run in the order they were registered; one that throws does not stop the others. */
export function registerStopHook(fn: () => void): () => void { hooks.add(fn); return () => { hooks.delete(fn); }; }
/** Run every registered hook. Returns how many ran and the errors of those that threw. */
export function runStopHooks(): { ran: number; errors: unknown[] } {
  const errors: unknown[] = []; let ran = 0;
  for (const f of [...hooks]) { try { f(); ran++; } catch (e) { errors.push(e); } }
  return { ran, errors };
}
