export const SACN_PORT = 5568;

export interface SacnOptions {
  universe: number;
  sequence: number;
  slots: ArrayLike<number>; // 1..512
  cid: Uint8Array; // 16 bytes
  sourceName?: string;
  priority?: number; // 0..200, default 100
  /** sync address (0 = none). Receivers hold the frame until a sync packet for this universe arrives. */
  syncUniverse?: number;
  /** set on the last packets of a stream so receivers drop it at once (E1.31 "stream terminated"). */
  terminate?: boolean;
}

/** sACN (ANSI E1.31) multicast address for a universe: 239.255.hi.lo */
export function sacnMulticastAddress(universe: number): string {
  if (!Number.isInteger(universe) || universe < 1 || universe > 63999) {
    throw new RangeError(`universe out of range: ${universe}`);
  }
  return `239.255.${(universe >> 8) & 0xff}.${universe & 0xff}`;
}

export function buildSacnPacket(o: SacnOptions): Uint8Array {
  const n = o.slots.length;
  if (n < 1 || n > 512) throw new RangeError(`slots length must be 1..512, got ${n}`);
  if (o.cid.length !== 16) throw new RangeError("cid must be 16 bytes");
  if (!Number.isInteger(o.universe) || o.universe < 1 || o.universe > 63999) {
    throw new RangeError(`universe out of range: ${o.universe}`);
  }
  const total = 126 + n; // 125 header bytes + start code (1) + n slots
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  // Root layer
  dv.setUint16(0, 0x0010); // preamble size
  dv.setUint16(2, 0x0000); // postamble size
  buf.set([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0x00, 0x00, 0x00], 4); // "ASC-E1.17\0\0\0"
  dv.setUint16(16, 0x7000 | (total - 16)); // flags + length
  dv.setUint32(18, 0x00000004); // VECTOR_ROOT_E131_DATA
  buf.set(o.cid, 22);
  // Framing layer
  dv.setUint16(38, 0x7000 | (total - 38));
  dv.setUint32(40, 0x00000002); // VECTOR_E131_DATA_PACKET
  const name = new TextEncoder().encode(o.sourceName ?? "lighting-nodes").slice(0, 63);
  buf.set(name, 44); // 64-byte field, null padded
  buf[108] = Math.min(200, Math.max(0, Math.floor(o.priority ?? 100)));
  dv.setUint16(109, o.syncUniverse ?? 0); // sync address
  buf[111] = o.sequence & 0xff;
  buf[112] = o.terminate ? 0x40 : 0; // options: bit 6 = stream terminated
  dv.setUint16(113, o.universe);
  // DMP layer
  dv.setUint16(115, 0x7000 | (total - 115));
  buf[117] = 0x02; // VECTOR_DMP_SET_PROPERTY
  buf[118] = 0xa1; // address type & data type
  dv.setUint16(119, 0x0000); // first property address
  dv.setUint16(121, 0x0001); // address increment
  dv.setUint16(123, n + 1); // property value count
  buf[125] = 0x00; // DMX start code
  for (let i = 0; i < n; i++) buf[126 + i] = (o.slots[i] ?? 0) & 0xff;
  return buf;
}

/** sACN synchronization packet (49 bytes): tells receivers to show the frames they hold for `syncUniverse`. */
export function buildSacnSync(o: { syncUniverse: number; sequence: number; cid: Uint8Array }): Uint8Array {
  if (!Number.isInteger(o.syncUniverse) || o.syncUniverse < 1 || o.syncUniverse > 63999) throw new RangeError(`sync universe out of range: ${o.syncUniverse}`);
  if (o.cid.length !== 16) throw new RangeError("cid must be 16 bytes");
  const buf = new Uint8Array(49);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, 0x0010);
  buf.set([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0x00, 0x00, 0x00], 4);
  dv.setUint16(16, 0x7000 | (49 - 16));
  dv.setUint32(18, 0x00000008); // VECTOR_ROOT_E131_EXTENDED
  buf.set(o.cid, 22);
  dv.setUint16(38, 0x7000 | (49 - 38));
  dv.setUint32(40, 0x00000001); // VECTOR_E131_EXTENDED_SYNCHRONIZATION
  buf[44] = o.sequence & 0xff;
  dv.setUint16(45, o.syncUniverse);
  return buf;
}
