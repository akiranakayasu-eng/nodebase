// The auto demo's host side. The scenario for this app is still to come (tracked in docs); no tools, no device output.
export function makeDemo() {
  return {
    scenarios: [] as { id: string; scenario: unknown }[],
    deviceTools: [] as string[],
    async callTool(id: string) { return { ok: false as const, reason: `unknown tool ${id}` }; },
    async snapshot() { return "empty"; },
    async restore() { /* nothing to restore */ },
    catalog: { tools: [] as string[], testids: ["slide-open", "slide-detect", "slide-export", "slide-play"] },
  };
}
