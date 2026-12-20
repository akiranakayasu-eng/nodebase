// The demo's host side: a copy of the sample (synthetic takes) and the way back. No tools, no device.
import { clearTakes } from "../../packages/choreo/src";
import { choreoScenario } from "./demo-scenario";
export const catalogTestids = ["choreo-panel", "choreo-load", "choreo-sample", "choreo-csv", "choreo-clear", "choreo-time", "choreo-legend", "choreo-note", "choreo-row-wall", "choreo-row-footprint", "choreo-row-partner", "choreo-row-height", "choreo-row-reach", "choreo-val-wall"];
export function makeDemo() {
  return {
    scenarios: [{ id: "choreo-tour", scenario: choreoScenario }],
    deviceTools: [] as string[],
    async callTool(id: string) { return { ok: false as const, reason: `unknown tool ${id}` }; },
    async snapshot() { return "empty"; },
    async restore() { clearTakes(); },
    catalog: { tools: [] as string[], testids: catalogTestids },
  };
}
