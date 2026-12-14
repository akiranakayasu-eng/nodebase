import type { GdtfChannel, GdtfMode } from "../../gdtf/src/types";

export interface FixtureInstance {
  id: string;
  mode: GdtfMode;
  universe: number; // 1-based
  address: number; // 1-based start address, 1..512
}

/** Highest DMX offset (1-based) a mode uses; its footprint length. */
export function footprint(mode: GdtfMode): number {
  let max = 0;
  for (const c of mode.channels) for (const o of c.offsets) if (o > max) max = o;
  return max;
}

function maxRaw(bits: number): number {
  return 2 ** bits - 1;
}

function channelOf(mode: GdtfMode, attribute: string): GdtfChannel | undefined {
  return mode.channels.find(
    (c) => c.offsets.length > 0 && (c.attribute === attribute || c.functions.some((f) => f.attribute === attribute)),
  );
}

/** Write a raw channel value (big-endian across its offsets) into a slot array. */
function writeRaw(slots: Uint8Array, base: number, offsets: number[], raw: number): void {
  const n = offsets.length;
  for (let i = 0; i < n; i++) {
    const shift = 8 * (n - 1 - i);
    slots[base + offsets[i]! - 1] = Math.floor(raw / 2 ** shift) % 256;
  }
}

export class Patch {
  private fixtures = new Map<string, FixtureInstance>();
  private universes = new Map<number, Uint8Array>();

  private slotsOf(universe: number): Uint8Array {
    let s = this.universes.get(universe);
    if (!s) this.universes.set(universe, (s = new Uint8Array(512)));
    return s;
  }

  addFixture(f: FixtureInstance): void {
    if (this.fixtures.has(f.id)) throw new Error(`duplicate fixture id: ${f.id}`);
    const len = footprint(f.mode);
    if (len === 0) throw new Error("mode has no DMX channels");
    if (f.address < 1 || f.address + len - 1 > 512) throw new RangeError(`fixture ${f.id} does not fit in the universe`);
    for (const o of this.fixtures.values()) {
      if (o.universe !== f.universe) continue;
      const a1 = f.address, b1 = f.address + len - 1;
      const a2 = o.address, b2 = o.address + footprint(o.mode) - 1;
      if (a1 <= b2 && a2 <= b1) throw new Error(`fixture ${f.id} overlaps ${o.id}`);
    }
    this.fixtures.set(f.id, f);
    const slots = this.slotsOf(f.universe);
    for (const c of f.mode.channels) {
      if (c.offsets.length === 0) continue;
      const def = c.functions[0]?.default ?? 0;
      writeRaw(slots, f.address - 1, c.offsets, def);
    }
  }

  removeFixture(id: string): void {
    const f = this.fixtures.get(id);
    if (!f) return;
    const slots = this.slotsOf(f.universe);
    slots.fill(0, f.address - 1, f.address - 1 + footprint(f.mode));
    this.fixtures.delete(id);
  }

  /** Set an attribute by a normalized value 0..1 (clamped). Returns false if the fixture or attribute is missing. */
  set(id: string, attribute: string, value: number): boolean {
    const f = this.fixtures.get(id);
    if (!f) return false;
    const c = channelOf(f.mode, attribute);
    if (!c) return false;
    const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    const raw = Math.round(v * maxRaw(c.bits));
    writeRaw(this.slotsOf(f.universe), f.address - 1, c.offsets, raw);
    return true;
  }

  /** Current slots of a universe (512 bytes). */
  slots(universe: number): Uint8Array {
    return this.slotsOf(universe);
  }

  /** Universes that have at least one fixture, sorted. */
  activeUniverses(): number[] {
    return [...new Set([...this.fixtures.values()].map((f) => f.universe))].sort((a, b) => a - b);
  }
}
