import { describe, it, expect } from "vitest";
import { createToolRegistry, createSession, validateArgs, redact, serializeConversation, parseConversation, type AssistantTool, type AssistantTransport, type Block } from "../src";
import { createHistory, type Graph } from "../../core/src";

const obj = (properties: Record<string, never> | Record<string, unknown>, required: string[] = []) => ({ type: "object" as const, properties: properties as never, required });
const reply = (...content: Block[]) => ({ content, stop_reason: content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn" });
const use = (id: string, name: string, input: Record<string, unknown>): Block => ({ type: "tool_use", id, name, input });
const scripted = (replies: ReturnType<typeof reply>[]): AssistantTransport & { seen: unknown[] } => { let i = 0; const seen: unknown[] = []; return { seen, async send(req) { seen.push(JSON.parse(JSON.stringify(req))); return replies[Math.min(i++, replies.length - 1)]; } }; };

function setup(opts: { confirm?: boolean | undefined; mode?: "preview" | "auto"; dry?: boolean } = {}) {
  const g: Graph = { schemaVersion: 1, plugins: [], nodes: [], edges: [], groups: [], assets: [] }; const h = createHistory(g);
  const reg = createToolRegistry(); const log: string[] = [];
  const add = (t: Partial<AssistantTool> & Pick<AssistantTool, "id" | "risk" | "run">) => reg.register({ ja: t.id, en: t.id, description: "d", schema: obj({ n: { type: "number", minimum: 0, maximum: 10 } }, ["n"]), ...t } as AssistantTool);
  add({ id: "doc.read", risk: "read", run: () => ({ ok: true, result: { nodes: g.nodes.length } }) });
  add({ id: "doc.add", risk: "edit", run: (a) => { for (let i = 0; i < (a.n as number); i++) h.addNode({ type: "x", id: `n${g.nodes.length}`, params: {}, pos: [0, 0] } as never); return { ok: true }; } });
  add({ id: "dev.send", risk: "device", run: (a, ctx) => { log.push(`send ${a.n} dry=${ctx.dryRun}`); return { ok: true }; } });
  add({ id: "dev.nope", risk: "edit", run: () => ({ ok: false, reason: "locked by the app" }) });
  const mk = (t: AssistantTransport) => createSession({ registry: reg, transport: t, batch: (l, f) => h.batchAsync(l, f), undo: () => h.undo(), getDryRun: () => opts.dry ?? true, mode: () => opts.mode ?? "preview", ...(opts.confirm === undefined ? {} : { confirmDevice: async () => !!opts.confirm }) });
  return { g, h, reg, log, mk };
}

describe("assistant core", () => {
  it("exposes only registered tools, with safe names and device warning", () => {
    const { reg } = setup(); const api = reg.toApi();
    expect(api.map((t) => t.name)).toEqual(["doc_read", "doc_add", "dev_send", "dev_nope"]);
    expect(api[2].description).toMatch(/real equipment/);
    expect(() => reg.register({ id: "doc.read", ja: "", en: "", description: "", schema: obj({}), risk: "read", run: () => ({ ok: true }) })).toThrow();
  });
  it("validates arguments", () => {
    const s = obj({ n: { type: "integer", minimum: 0 }, m: { type: "string", enum: ["a"] } }, ["n"]);
    expect(validateArgs(s, { n: 1, m: "a" })).toEqual([]);
    expect(validateArgs(s, {}).length).toBe(1); expect(validateArgs(s, { n: 1.5 }).length).toBe(1); expect(validateArgs(s, { n: 1, m: "b" }).length).toBe(1);
  });
  it("an unregistered tool is refused and reported to Claude", async () => {
    const { mk } = setup(); const t = scripted([reply(use("1", "hack_everything", { n: 1 })), reply({ type: "text", text: "sorry" })]);
    const s = mk(t); await s.instruct("go");
    const last = t.seen[1] as { messages: { content: Block[] }[] }; const res = (last.messages.at(-1)!.content as Block[])[0];
    expect(res).toMatchObject({ type: "tool_result", is_error: true }); expect(JSON.stringify(res)).toMatch(/no such tool/);
  });
  it("one instruction = one undo step; reject undoes it; keep does not", async () => {
    const { g, mk } = setup(); const t = scripted([reply(use("1", "doc_add", { n: 2 }), use("2", "doc_add", { n: 1 })), reply({ type: "text", text: "done" })]);
    const s = mk(t); const r = await s.instruct("add"); expect(r.edited).toBe(true); expect(g.nodes.length).toBe(3); expect(s.pending).toBe(true);
    await expect(s.instruct("again")).rejects.toThrow(); s.reject(); expect(g.nodes.length).toBe(0); expect(s.pending).toBe(false);
    const s2 = mk(scripted([reply(use("1", "doc_add", { n: 1 })), reply({ type: "text", text: "ok" })])); await s2.instruct("add"); s2.keep(); expect(g.nodes.length).toBe(1);
  });
  it("auto mode keeps at once; read-only instruction is never pending", async () => {
    const a = setup({ mode: "auto" }); const sa = a.mk(scripted([reply(use("1", "doc_add", { n: 1 })), reply({ type: "text", text: "ok" })])); await sa.instruct("x"); expect(sa.pending).toBe(false); expect(a.g.nodes.length).toBe(1);
    const b = setup(); const sb = b.mk(scripted([reply(use("1", "doc_read", { n: 1 })), reply({ type: "text", text: "ok" })])); const r = await sb.instruct("x"); expect(r.edited).toBe(false); expect(sb.pending).toBe(false);
  });
  it("a device tool needs a person's yes every time, and gets dry-run as it is", async () => {
    const no = setup({ confirm: undefined }); await no.mk(scripted([reply(use("1", "dev_send", { n: 5 })), reply({ type: "text", text: "x" })])).instruct("x"); expect(no.log).toEqual([]);
    const deny = setup({ confirm: false }); await deny.mk(scripted([reply(use("1", "dev_send", { n: 5 })), reply({ type: "text", text: "x" })])).instruct("x"); expect(deny.log).toEqual([]);
    const yes = setup({ confirm: true, dry: true }); await yes.mk(scripted([reply(use("1", "dev_send", { n: 5 })), reply({ type: "text", text: "x" })])).instruct("x"); expect(yes.log).toEqual(["send 5 dry=true"]);
  });
  it("a refusal by the app goes back to Claude with its reason; limits stop a runaway loop", async () => {
    const { mk } = setup(); const t = scripted([reply(use("1", "dev_nope", { n: 1 })), reply({ type: "text", text: "x" })]); await mk(t).instruct("x");
    expect(JSON.stringify((t.seen[1] as { messages: unknown[] }).messages.at(-1))).toMatch(/locked by the app/);
    const loop = setup(); const forever = scripted([reply(use("1", "doc_read", { n: 1 }))]); const ev: string[] = [];
    const s = createSession({ registry: loop.reg, transport: forever, batch: (l, f) => loop.h.batchAsync(l, f), undo: () => loop.h.undo(), getDryRun: () => true, limits: { toolCallsPerInstruction: 3 }, onEvent: (e) => ev.push(e.kind) });
    await s.instruct("x"); expect(ev).toContain("limit");
  });
  it("redacts keys and round-trips a conversation file", () => {
    expect(redact("key sk-ant-abc12345XYZ and mysecret1", ["mysecret1"])).not.toMatch(/abc12345|mysecret1/);
    const m = [{ role: "user" as const, content: "hi" }]; expect(parseConversation(serializeConversation(m))).toEqual(m); expect(() => parseConversation("{}")).toThrow();
  });
});

import { createAnthropicTransport } from "../src";
describe("anthropic transport", () => {
  const KEY = "sk-ant-secretsecret123";
  it("puts the key only in the header and returns just the reply", async () => {
    let seen: { headers: Record<string, string>; body: string } | null = null;
    const t = createAnthropicTransport({ getKey: async () => KEY, fetch: async (_u, init) => { seen = init; return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "hi" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, echoedKey: KEY }), text: async () => "" }; } });
    const r = await t.send({ system: "s", messages: [{ role: "user", content: "x" }], tools: [] });
    expect(seen!.headers["x-api-key"]).toBe(KEY); expect(seen!.body).not.toContain(KEY); expect(JSON.stringify(r)).not.toContain(KEY);
  });
  it("redacts the key from error texts and refuses without a key", async () => {
    const t = createAnthropicTransport({ getKey: async () => KEY, fetch: async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => `bad key ${KEY}` }) });
    await expect(t.send({ system: "", messages: [], tools: [] })).rejects.toThrow(/401/); await t.send({ system: "", messages: [], tools: [] }).catch((e) => expect(String(e.message)).not.toContain(KEY));
    await expect(createAnthropicTransport({ getKey: async () => null }).send({ system: "", messages: [], tools: [] })).rejects.toThrow(/No API key/);
  });
});
