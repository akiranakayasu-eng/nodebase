export function paramCount(sizes: number[]): number {
  let n = 0;
  for (let i = 0; i < sizes.length - 1; i++) n += sizes[i] * sizes[i + 1] + sizes[i + 1];
  return n;
}
/** tanh hidden layers, sigmoid output. Weights per layer: W (row-major, out x in) then b. */
export function mlpForward(sizes: number[], weights: ArrayLike<number>, obs: ArrayLike<number>): Float32Array {
  let cur: number[] = Array.from(obs);
  let off = 0;
  for (let l = 0; l < sizes.length - 1; l++) {
    const nin = sizes[l], nout = sizes[l + 1];
    const next = new Array<number>(nout);
    for (let o = 0; o < nout; o++) {
      let s = weights[off + nin * nout + o];
      for (let i = 0; i < nin; i++) s += weights[off + o * nin + i] * (cur[i] ?? 0);
      next[o] = l === sizes.length - 2 ? 1 / (1 + Math.exp(-s)) : Math.tanh(s);
    }
    off += nin * nout + nout;
    cur = next;
  }
  return Float32Array.from(cur);
}
