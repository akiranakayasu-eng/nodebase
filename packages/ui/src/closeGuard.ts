// "Is the app live?" for the quit / close confirmation. An app (or the base Output panel) registers a check; the shell asks before the window closes.
// Neutral: no app names. Live means something is really being sent (output ON and not dry-run), not merely that a window is open.
const checks = new Set<() => boolean>();
/** Register a function that returns true while real output is going out. Returns a function that removes it. */
export function registerLiveCheck(fn: () => boolean): () => void { checks.add(fn); return () => { checks.delete(fn); }; }
/** True when any registered check says output is live. A check that throws counts as not live (and does not stop the others). */
export function isLive(): boolean { for (const f of [...checks]) { try { if (f()) return true; } catch { /* ignore */ } } return false; }
/** What the window reports when asked to close. */
export interface CloseState { unsaved: boolean; live: boolean }
