/** A parameter track: keys `[time(s), value]` sorted by time. Linear between keys, held before the first and after the last. */
export type Key = [number, number];
export function sampleTrack(keys: Key[], t: number): number | undefined {
  if (keys.length === 0) return undefined;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0); }
  }
  return last[1];
}
/** Insert or replace the key at (about) the same time; keeps the list sorted. */
export function withKey(keys: Key[], k: Key): Key[] {
  const out = keys.filter((x) => Math.abs(x[0] - k[0]) > 1e-6); out.push(k); return out.sort((a, b) => a[0] - b[0]);
}
