// 照明アプリの main 側: renderer から来た universe を sACN で送る。基盤・シェルはここを知らない。
// Lighting app, main-process side: sends the universes the renderer hands over via sACN. The base and the shell do not know this file.
import { type Sender } from "../../packages/output/src";
import { createNodeSender } from "../../packages/output/src/node";

let sender: Sender | undefined;
export const ioHandlers: Record<string, (payload: unknown) => void> = {
  "lighting.sacn"(payload) {
    const p = payload as { universe?: unknown; slots?: unknown };
    if (!Number.isInteger(p?.universe) || !(p.slots instanceof Uint8Array)) return; // 形が違うものは捨てる / ignore malformed
    sender ??= createNodeSender({ sourceName: "nodebase lighting" });
    sender.sendSacn(p.universe as number, p.slots);
  },
};
