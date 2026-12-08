const q = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** PROVISIONAL 10ch layout: ch1-3 SMA A/B/C, ch4 LED, ch5 direction (0..255 = 0..360deg), ch6 strength, ch7-10 = 0. Inputs 0..255. */
export function packChannels10(a: number, b: number, c: number, led: number, dir: number, strength: number): Uint8Array {
  const o = new Uint8Array(10);
  o[0] = q(a); o[1] = q(b); o[2] = q(c); o[3] = q(led); o[4] = q(dir); o[5] = q(strength);
  return o;
}

/** PROVISIONAL 4ch layout (spider robot): ch1-3 SMA A/B/C, ch4 LED. Inputs 0..255. */
export function packChannels4(a: number, b: number, c: number, led: number): Uint8Array {
  return Uint8Array.of(q(a), q(b), q(c), q(led));
}
