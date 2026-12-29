// Slide Extractor, main-process side: runs the Python engine (slidex.service) and relays JSON lines. The base and the shell do not know this file.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { dialog } from "electron";

type Push = (id: string, payload: unknown) => void;
let push: Push = () => {};
let child: ChildProcessWithoutNullStreams | undefined; let buf = "";
const home = (): string => process.env.SLIDEX_HOME ?? path.join(homedir(), "Downloads", "test_apps", "SlideExtractor");
const python = (): string => process.env.SLIDEX_PYTHON ?? path.join(home(), ".venv", "bin", "python");

function engine(): ChildProcessWithoutNullStreams {
  if (child && !child.killed) return child;
  const c = spawn(python(), ["-m", "slidex.service"], { cwd: home(), env: { ...process.env, PYTHONUNBUFFERED: "1" } });
  c.stdout.setEncoding("utf8");
  c.stdout.on("data", (d: string) => { buf += d; let i: number; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); try { push("slide.engine", JSON.parse(line)); } catch { /* not JSON: ignore */ } } });
  c.stderr.on("data", (d: Buffer) => console.error("slidex:", d.toString()));
  c.on("exit", () => { child = undefined; });
  child = c; return c;
}
export const startMain = (ctx: { push: Push }): void => { push = ctx.push; };
export const ioHandlers: Record<string, (payload: unknown) => void> = {
  "slide.engine"(payload) {
    const p = payload as { id?: number; cmd?: unknown; out?: unknown } | null;
    if (!p || typeof p.cmd !== "string") return;
    if (p.cmd === "pick-video") { void dialog.showOpenDialog({ properties: ["openFile"], filters: [{ name: "Video", extensions: ["mp4", "mov", "m4v"] }] }).then((r) => { if (!r.canceled && r.filePaths[0]) push("slide.engine", { event: "picked", path: r.filePaths[0] }); }); return; }
    if (p.cmd === "export" && !p.out) { void dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] }).then((r) => { if (!r.canceled && r.filePaths[0]) engine().stdin.write(JSON.stringify({ ...p, out: r.filePaths[0] }) + "\n"); }); return; }
    engine().stdin.write(JSON.stringify(p) + "\n");
  },
};
