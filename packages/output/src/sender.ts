import { createSocket } from "node:dgram";
import { randomBytes } from "node:crypto";
import { buildSacnPacket, sacnMulticastAddress, SACN_PORT } from "./sacn";
import { buildArtDmx, ARTNET_PORT } from "./artnet";

/** The part of a UDP socket the sender needs; tests inject a dummy. */
export interface UdpSocketLike {
  send(msg: Uint8Array, port: number, address: string, cb?: (err: Error | null) => void): void;
  close?(): void;
}

export interface Sender {
  sendSacn(universe: number, slots: ArrayLike<number>): void;
  sendArtnet(host: string, universe: number, slots: ArrayLike<number>): void;
  close(): void;
}

export function createSender(opts: { socket?: UdpSocketLike; cid?: Uint8Array; sourceName?: string } = {}): Sender {
  const socket: UdpSocketLike = opts.socket ?? (createSocket("udp4") as unknown as UdpSocketLike);
  const cid = opts.cid ?? new Uint8Array(randomBytes(16));
  const sacnSeq = new Map<number, number>();
  const artSeq = new Map<number, number>();
  const next = (m: Map<number, number>, u: number) => {
    const v = m.get(u) ?? 0;
    m.set(u, (v + 1) & 0xff);
    return v;
  };
  return {
    sendSacn(universe, slots) {
      const pkt = buildSacnPacket({ universe, sequence: next(sacnSeq, universe), slots, cid, sourceName: opts.sourceName });
      socket.send(pkt, SACN_PORT, sacnMulticastAddress(universe));
    },
    sendArtnet(host, universe, slots) {
      socket.send(buildArtDmx({ universe, sequence: next(artSeq, universe), slots }), ARTNET_PORT, host);
    },
    close() {
      socket.close?.();
    },
  };
}
