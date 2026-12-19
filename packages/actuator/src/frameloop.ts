// 暫定: 基盤に「毎 tick の知らせ」が出るまで、パネルが自分で毎フレーム描き直す（約 30fps）。基盤の知らせが出たら、これを消してそれに載せ替える（基盤スレッドに依頼済み）。
// Interim: until the base pushes a per-tick event to panels, a panel redraws itself every frame (~30 fps). To be replaced by the base's event (requested from the base thread).
type Raf = { requestAnimationFrame(f: (t: number) => void): number; cancelAnimationFrame(id: number): void };
export function everyFrame(fn: () => void, minMs = 33): () => void {
  const g = globalThis as unknown as Partial<Raf>; if (!g.requestAnimationFrame) return () => {};
  let id = 0, last = 0, dead = false;
  const loop = (t: number) => { if (dead) return; if (t - last >= minMs) { last = t; try { fn(); } catch { /* a draw error must not stop the loop */ } } id = g.requestAnimationFrame!(loop); };
  id = g.requestAnimationFrame(loop);
  return () => { dead = true; g.cancelAnimationFrame?.(id); };
}
