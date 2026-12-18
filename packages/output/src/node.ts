// Node only (the main process): the real UDP socket. Kept out of index.ts so that a browser build (an Electron renderer) never sees node:dgram.
import { createSocket } from "node:dgram";
import { createSender, type Sender, type UdpSocketLike } from "./sender";

export function createNodeSocket(): UdpSocketLike { return createSocket("udp4") as unknown as UdpSocketLike; }
export function createNodeSender(opts: { cid?: Uint8Array; sourceName?: string; priority?: number } = {}): Sender { return createSender({ ...opts, socket: createNodeSocket() }); }
