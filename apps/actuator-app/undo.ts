// Undo 1 本: ui-core がアプリ全体の 1 本の並びを持ち、各ドキュメントの履歴（nodebase の createHistory）は「持ち主」として実行だけを担う。
// One undo sequence for the whole app: ui-core owns the order, each document's nodebase history is an owner that only performs undo/redo.
// App-side bridge: knows both packages structurally, imports neither.
import type { createHistory, HistoryStep } from "../../packages/core/src";

type Hist = ReturnType<typeof createHistory>;
interface Step { label: string; owner?: string; group?: string }
export interface UiCoreHistoryApi {
  historyNew(capacity?: number): number; historyPush(id: number, step: { owner?: string; label: string; group?: string; grouped?: boolean }): Step[];
  historyUndo(id: number): { step: Step | null }; historyRedo(id: number): { step: Step | null }; historyFail(id: number, dir: "undo" | "redo"): unknown;
  historyRemoveOwner(id: number, owner: string): unknown;
}

export function createOneUndo(core: UiCoreHistoryApi, capacity = 100000) {
  const id = core.historyNew(capacity);
  const owners = new Map<string, Hist>();
  /** Every owner's history reports its new steps here (merged steps report nothing, so both sides stay in step). */
  const onStep = (owner: string) => (s: HistoryStep) => {
    // `dropped` also lists redo steps cut off by this push. Only the pushing owner's own history clears its redo list; another owner may keep a stale redo entry (its canRedo can read true), but ui-core never asks it to redo a dropped step, so this is harmless. Capacity is so large it is never reached.
    core.historyPush(id, { owner, label: s.label, ...(s.key ? { group: s.key } : {}) });
  };
  return {
    onStep,
    /** Register a document's history under its id (create it with `createHistory(graph, { max: Infinity, onStep: one.onStep(docId) })`). */
    attach(owner: string, h: Hist) { owners.set(owner, h); },
    /** The document was closed or replaced: its steps leave the shared sequence. */
    detach(owner: string) { owners.delete(owner); core.historyRemoveOwner(id, owner); },
    undo(): string | null { const { step } = core.historyUndo(id); if (!step) return null; const h = owners.get(step.owner ?? ""); if (!h || !h.canUndo) { core.historyFail(id, "undo"); return null; } h.undo(); return step.owner ?? null; },
    redo(): string | null { const { step } = core.historyRedo(id); if (!step) return null; const h = owners.get(step.owner ?? ""); if (!h || !h.canRedo) { core.historyFail(id, "redo"); return null; } h.redo(); return step.owner ?? null; },
  };
}
