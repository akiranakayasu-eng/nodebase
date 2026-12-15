import { createContext } from "react";
import type { Graph, Registry } from "../../core/src";
/** What Preferences needs to know about the running app (the registry of loaded plugins and the open graph). Provided by `App`. */
export const HostInfoContext = createContext<{ registry: Registry; graph: Graph } | null>(null);
