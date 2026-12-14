import { loadGdtf } from "../../gdtf/src/load";
import { makeFixtureNodeType } from "./fixtureNode";
import type { PluginHost } from "./types";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";

/** Read a .gdtf file and register one node type per DMX mode. Returns the node type names (already-registered ones included). */
export function addGdtf(host: PluginHost, bytes: Uint8Array): string[] {
  const fx = loadGdtf(bytes);
  const names: string[] = [];
  for (const mode of fx.modes) {
    const type = `lighting.fixture.${slug(fx.manufacturer)}.${slug(fx.name)}.${slug(mode.name)}`;
    try { host.registerNodeType(makeFixtureNodeType(type, mode)); } catch (e) { if (!/duplicate/.test(String((e as Error).message))) throw e; }
    names.push(type);
  }
  return names;
}
