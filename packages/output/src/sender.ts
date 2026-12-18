import { buildSacnPacket, buildSacnSync, sacnMulticastAddress, SACN_PORT } from "./sacn";
import { buildArtDmx, ARTNET_PORT } from "./artnet";

/** The part of a UDP socket the sender needs; tests inject a dummy. */
export interface UdpSocketLike {
  send(msg: Uint8Array, port: number, address: string, cb?: (err: Error | null) => void): void;
  close?(): void;
}

/** Per-call options for sACN: a unicast host replaces the multicast group (use it on networks that block multicast). */
export interface SacnSendOptions { priority?: number; unicast?: string; syncUniverse?: number }

export interface Sender {
  sendSacn(universe: number, slots: ArrayLike<number>, opts?: SacnSendOptions): void;
  /** Tell receivers the stream for this universe ended (3 packets with the terminate bit, per E1.31). */
  terminateSacn(universe: number, opts?: { unicast?: string }): void;
  /** All-zero 512-slot frame (send before closing so outputs go dark), then the terminate packets. */
  blackoutSacn(universe: number, opts?: { unicast?: string; priority?: number }): void;
  /** Release the frames held for `syncUniverse` on all receivers at once. */
  sendSacnSync(syncUniverse: number, opts?: { unicast?: string }): void;
  sendArtnet(host: string, universe: number, slots: ArrayLike<number>): void;
  close(): void;
}

export function createSender(opts: { socket?: UdpSocketLike; cid?: Uint8Array; sourceName?: string; priority?: number } = {}): Sender {
  // No Node import here, so this file can go into a browser build (an Electron renderer). The real UDP socket comes from the caller: `createNodeSender()` in "./node" (main process), or any `{ send }` object.
  const socket = opts.socket;
  if (!socket) throw new Error("createSender: pass a socket ({ send(msg, port, address) }). In Node use createNodeSender() from @nodebase/output/src/node; in a browser renderer, pass a socket that forwards to the main process.");
  const cid = opts.cid ?? crypto.getRandomValues(new Uint8Array(16));
  const sacnSeq = new Map<number, number>();
  const artSeq = new Map<number, number>();
  const syncSeq = new Map<number, number>();
  const next = (m: Map<number, number>, u: number) => {
    const v = m.get(u) ?? 0;
    m.set(u, (v + 1) & 0xff);
    return v;
  };
  return {
    sendSacn(universe, slots, o = {}) {
      const pkt = buildSacnPacket({ universe, sequence: next(sacnSeq, universe), slots, cid, sourceName: opts.sourceName, priority: o.priority ?? opts.priority, syncUniverse: o.syncUniverse });
      socket.send(pkt, SACN_PORT, o.unicast ?? sacnMulticastAddress(universe));
    },
    terminateSacn(universe, o = {}) {
      for (let i = 0; i < 3; i++) {
        const pkt = buildSacnPacket({ universe, sequence: next(sacnSeq, universe), slots: [0], cid, sourceName: opts.sourceName, priority: opts.priority, terminate: true });
        socket.send(pkt, SACN_PORT, o.unicast ?? sacnMulticastAddress(universe));
      }
    },
    blackoutSacn(universe, o = {}) {
      this.sendSacn(universe, new Uint8Array(512), { unicast: o.unicast, priority: o.priority });
      this.terminateSacn(universe, { unicast: o.unicast });
    },
    sendSacnSync(syncUniverse, o = {}) {
      socket.send(buildSacnSync({ syncUniverse, sequence: next(syncSeq, syncUniverse), cid }), SACN_PORT, o.unicast ?? sacnMulticastAddress(syncUniverse));
    },
    sendArtnet(host, universe, slots) {
      socket.send(buildArtDmx({ universe, sequence: next(artSeq, universe), slots }), ARTNET_PORT, host);
    },
    close() {
      socket.close?.();
    },
  };
}

/** Frame-rate limiter: `allow(nowMs)` is true at most `hz` times per second. DMX512 tops out near 44 Hz; sACN senders usually stay at or below that. */
export function createFrameLimiter(hz: number): { allow(nowMs: number): boolean } {
  if (!(hz > 0)) throw new RangeError("hz must be > 0");
  const gap = 1000 / hz;
  let last = -Infinity;
  return { allow(nowMs) { if (nowMs - last < gap - 1e-6) return false; last = nowMs; return true; } };
}
