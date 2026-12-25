import type { GdtfMode } from "../../gdtf/src/types";
import { makeFixtureNodeType } from "./fixtureNode";
import { universeNodeType } from "./universeNode";
import { rigNodeType } from "./rig";
import { stagePanel } from "./stagePanel";
import { makeFixturesPanel } from "./fixturesPanel";
import { createSacnAdapter } from "./sacnAdapter";
import type { Plugin, PluginHost } from "./types";

export function createLightingPlugin(): Plugin {
  return {
    id: "lighting", name: "Lighting", description: "Fixtures, patch, DMX / sACN output and the stage view.", requires: ["std"],
    version: "0.0.1",
    register(host: PluginHost) {
      host.registerNodeType(universeNodeType);
      host.registerNodeType(rigNodeType);
      host.registerIO(createSacnAdapter());
      host.registerPanel(stagePanel);
      host.registerPanel(makeFixturesPanel(host));
    },
  };
}

/** Register one GDTF fixture mode as a node type. */
export function registerFixtureMode(host: PluginHost, typeName: string, mode: GdtfMode): void {
  host.registerNodeType(makeFixtureNodeType(typeName, mode));
}
