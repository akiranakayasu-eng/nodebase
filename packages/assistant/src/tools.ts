/** How much a tool can affect: `read` only looks; `edit` changes the document (graph, settings) and can be undone; `device` can affect real equipment and always needs a human's yes. */
export type ToolRisk = "read" | "edit" | "device";

/** A small JSON Schema (the subset the checker below understands). */
export interface JsonSchema { type?: "object" | "string" | "number" | "integer" | "boolean" | "array"; description?: string; enum?: unknown[]; properties?: Record<string, JsonSchema>; required?: string[]; items?: JsonSchema; minimum?: number; maximum?: number; minLength?: number; maxLength?: number; additionalProperties?: boolean }

export interface ToolContext {
  /** The app's dry-run switch at this moment. A `device` tool must not send anything real while it is true (the session never turns it off). */
  dryRun: boolean;
  /** Set when the call is a re-run for a preview; tools do not need to look at it. */
  signal?: { aborted: boolean };
}
export type ToolResult = { ok: true; result?: unknown } | { ok: false; reason: string };

/** What an app registers. The base knows nothing about the app: it only lists these, validates the arguments and runs them. */
export interface AssistantTool {
  /** Stable id (the app's own naming, e.g. "layout.add"). Sent to Claude as a safe name (letters, digits, _ and -). */
  id: string;
  ja: string; en: string;
  /** What the tool does, for Claude (English is best). */
  description: string;
  /** Arguments as a JSON Schema object. */
  schema: JsonSchema;
  risk: ToolRisk;
  run(args: Record<string, unknown>, ctx: ToolContext): ToolResult | Promise<ToolResult>;
}

export interface ApiToolDef { name: string; description: string; input_schema: JsonSchema }

/** The only way into the app: Claude sees, and the session can call, exactly the tools registered here. */
export function createToolRegistry() {
  const tools = new Map<string, AssistantTool>();
  const safe = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const byName = new Map<string, AssistantTool>();
  return {
    register(t: AssistantTool) {
      if (tools.has(t.id)) throw new Error(`tool already registered: ${t.id}`);
      const name = safe(t.id); if (byName.has(name)) throw new Error(`tool name collides: ${name}`);
      if (t.schema.type !== "object") throw new Error(`tool ${t.id}: schema must be an object`);
      tools.set(t.id, t); byName.set(name, t);
    },
    list: () => [...tools.values()],
    get: (name: string) => byName.get(name),
    nameOf: (id: string) => safe(id),
    /** The tool definitions for the Claude API (`tools`). */
    toApi: (): ApiToolDef[] => [...byName].map(([name, t]) => ({ name, description: `${t.description}${t.risk === "device" ? " (affects real equipment: a person must confirm each call)" : ""}`, input_schema: t.schema })),
  };
}
export type ToolRegistry = ReturnType<typeof createToolRegistry>;

/** Checks arguments against the schema subset. Returns a list of problems (empty = valid); never throws. */
export function validateArgs(schema: JsonSchema, value: unknown, path = "args"): string[] {
  const bad: string[] = [];
  const t = schema.type;
  const isObj = typeof value === "object" && value !== null && !Array.isArray(value);
  if (t === "object") {
    if (!isObj) return [`${path}: expected an object`];
    const o = value as Record<string, unknown>;
    for (const k of schema.required ?? []) if (!(k in o)) bad.push(`${path}.${k}: required`);
    for (const [k, v] of Object.entries(o)) { const s = schema.properties?.[k]; if (s) bad.push(...validateArgs(s, v, `${path}.${k}`)); else if (schema.additionalProperties === false) bad.push(`${path}.${k}: not allowed`); }
  } else if (t === "string") { if (typeof value !== "string") bad.push(`${path}: expected a string`); else { if (schema.minLength !== undefined && value.length < schema.minLength) bad.push(`${path}: too short`); if (schema.maxLength !== undefined && value.length > schema.maxLength) bad.push(`${path}: too long`); } }
  else if (t === "number" || t === "integer") { if (typeof value !== "number" || !Number.isFinite(value) || (t === "integer" && !Number.isInteger(value))) bad.push(`${path}: expected ${t === "integer" ? "an integer" : "a number"}`); else { if (schema.minimum !== undefined && value < schema.minimum) bad.push(`${path}: below ${schema.minimum}`); if (schema.maximum !== undefined && value > schema.maximum) bad.push(`${path}: above ${schema.maximum}`); } }
  else if (t === "boolean") { if (typeof value !== "boolean") bad.push(`${path}: expected true or false`); }
  else if (t === "array") { if (!Array.isArray(value)) bad.push(`${path}: expected an array`); else if (schema.items) value.forEach((v, i) => bad.push(...validateArgs(schema.items!, v, `${path}[${i}]`))); }
  if (schema.enum && !schema.enum.includes(value)) bad.push(`${path}: must be one of ${schema.enum.map((x) => JSON.stringify(x)).join(", ")}`);
  return bad;
}
