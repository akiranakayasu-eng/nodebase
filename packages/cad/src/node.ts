/// <reference types="node" />
// Main-process side (Node / Electron main): runs the helper program and answers the page's requests. Not imported by pages.
// An app's main file (`nodebaseAppMain`) re-exports these handlers next to its own:
//   import { cadMain } from "@nodebase/cad/src/node"; const cad = cadMain();
//   export const ioHandlers = { ...cad.ioHandlers }; export const startMain = cad.startMain;
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import * as path from "node:path";
import { IO_ANSWER, IO_REQUEST, type CadEngine, transportEngine } from "./engine";

export const HELPER_NAME = process.platform === "win32" ? "nodebase-cad-helper.exe" : "nodebase-cad-helper";

/** Where the helper is: $NODEBASE_CAD_HELPER, else <app resources>/cad/<name> (the packaged app), else null. */
export function findHelper(): string | null {
  const env = process.env.NODEBASE_CAD_HELPER; if (env && existsSync(env)) return env;
  const res = (process as { resourcesPath?: string }).resourcesPath; if (res) { const p = path.join(res, "cad", HELPER_NAME); if (existsSync(p)) return p; }
  return null;
}

/** One helper process answering one request at a time, in order; restarted if it dies. */
export function stdioTransport(helperPath: string) {
  let proc: ChildProcessWithoutNullStreams | null = null; let buf = ""; let n = 0;
  const wait = new Map<number, (a: Record<string, unknown>) => void>();
  const start = () => {
    const p = spawn(helperPath, [], { stdio: ["pipe", "pipe", "pipe"] }); proc = p; buf = "";
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", (d: string) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
      let a: Record<string, unknown>; try { a = JSON.parse(line); } catch { continue; } const f = wait.get(Number(a.id)); if (f) { wait.delete(Number(a.id)); f(a); } } });
    p.stderr.on("data", () => { /* OCCT may print warnings; ignored */ });
    p.on("exit", () => { if (proc === p) proc = null; for (const [id, f] of wait) f({ id, ok: false, error: "CAD helper stopped" }); wait.clear(); });
  };
  const send = (req: Record<string, unknown>) => new Promise<Record<string, unknown>>((res) => {
    if (!proc) start(); const id = ++n; wait.set(id, res); proc!.stdin.write(JSON.stringify({ ...req, id }) + "\n");
  });
  return { send, stop: () => { proc?.kill(); proc = null; } };
}

/** An engine in this process (tests, scripts, the main process itself). */
export function nodeEngine(helperPath = findHelper()): (CadEngine & { stop(): void }) | null {
  if (!helperPath) return null; const t = stdioTransport(helperPath); return Object.assign(transportEngine(t.send), { stop: t.stop });
}

/** IO handlers for the shell: the page's `nodebase.cad.request` goes to the helper, the answer comes back as `nodebase.cad.answer`. */
export function cadMain(helperPath = findHelper()) {
  let push: ((id: string, payload: unknown) => void) | null = null; const t = helperPath ? stdioTransport(helperPath) : null;
  return {
    ioHandlers: {
      [IO_REQUEST](payload: unknown) {
        const req = payload as Record<string, unknown>; const id = req?.id;
        if (!t) { push?.(IO_ANSWER, { id, ok: false, error: "CAD helper not bundled with this app" }); return; }
        t.send(req).then((a) => push?.(IO_ANSWER, { ...a, id }));
      },
    } as Record<string, (payload: unknown) => void>,
    startMain(ctx: { push(id: string, payload: unknown): void }) { push = ctx.push; },
    stop() { t?.stop(); },
  };
}
