import type { GdtfChannel, GdtfMode } from "./types";
export * from "./types";
export { parseGdtfXml } from "./parse";
export { loadGdtf } from "./load";

/** Unique attribute names used in a mode (Dimmer, Pan, Tilt, ColorAdd_R, ...), in channel order. */
export function attributeNames(mode: GdtfMode): string[] {
  const seen = new Set<string>();
  for (const c of mode.channels) {
    for (const f of c.functions) if (f.attribute) seen.add(f.attribute);
    if (c.attribute) seen.add(c.attribute);
  }
  return [...seen];
}

/** Find the channel that carries an attribute: offsets are 1-based from the fixture start address. */
export function channelFor(mode: GdtfMode, attribute: string): { offsets: number[]; bits: 8 | 16 | 24 | 32; channel: GdtfChannel } | undefined {
  const channel = mode.channels.find((c) => c.attribute === attribute || c.functions.some((f) => f.attribute === attribute));
  return channel ? { offsets: channel.offsets, bits: channel.bits, channel } : undefined;
}
