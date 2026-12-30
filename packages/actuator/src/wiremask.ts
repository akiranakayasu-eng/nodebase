// 線の ON/OFF（E/N/W/S）: OFF の線は電圧 0 になり、群・Tube 3D・Voltage・出力すべての動きに反映される。保存されない（起動のたびに全部 ON）。
// Wire ON/OFF (E/N/W/S): an OFF wire gets 0 volts everywhere (swarm, Tube 3D, Voltage, output). Session-only: every wire is ON at each start.
export const wireOn: [boolean, boolean, boolean, boolean] = [true, true, true, true];
export const wiresAllOn = (): boolean => wireOn.every(Boolean);
/** A copy of `d` ([e,n,w,s] per segment) with the OFF wires zeroed; `d` itself when all are ON. */
export function maskDrive<T extends ArrayLike<number>>(d: T): T | Float32Array {
  if (wiresAllOn()) return d;
  const o = Float32Array.from(d); for (let i = 0; i < o.length; i++) if (!wireOn[i % 4]) o[i] = 0; return o;
}
export function maskRows(rows: [number, number, number, number][]): [number, number, number, number][] {
  return wiresAllOn() ? rows : rows.map((r) => r.map((v, k) => (wireOn[k] ? v : 0)) as [number, number, number, number]);
}
