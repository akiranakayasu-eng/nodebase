export const ARTNET_PORT = 6454;

export interface ArtDmxOptions {
  universe: number; // 15-bit port-address
  sequence: number;
  slots: ArrayLike<number>; // 1..512
}

export function buildArtDmx(o: ArtDmxOptions): Uint8Array {
  let n = o.slots.length;
  if (n < 1 || n > 512) throw new RangeError(`slots length must be 1..512, got ${n}`);
  if (n % 2 === 1) n += 1; // length must be even
  const buf = new Uint8Array(18 + n);
  buf.set([0x41, 0x72, 0x74, 0x2d, 0x4e, 0x65, 0x74, 0x00], 0); // "Art-Net\0"
  buf[8] = 0x00;
  buf[9] = 0x50; // OpDmx 0x5000, low byte first
  buf[10] = 0x00;
  buf[11] = 14; // ProtVer
  buf[12] = o.sequence & 0xff;
  buf[13] = 0; // physical
  buf[14] = o.universe & 0xff; // SubUni
  buf[15] = (o.universe >> 8) & 0x7f; // Net
  buf[16] = (n >> 8) & 0xff;
  buf[17] = n & 0xff;
  for (let i = 0; i < o.slots.length; i++) buf[18 + i] = (o.slots[i] ?? 0) & 0xff;
  return buf;
}
