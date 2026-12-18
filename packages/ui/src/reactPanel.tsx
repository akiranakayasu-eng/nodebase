import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { PanelApi, PanelDef, PanelInstance } from "../../core/src";

/**
 * reactPanel: write a panel as a React component. Gives the PanelDef (id, title, icon, minSize, slot "own" …) and a render function; the base mounts it
 * into the area ui-core gives the panel, re-renders on host events and unmounts it when the area closes. One instance per kind is the rule for a base panel
 * (`maxInstances: 1`, the default here); position and sizes must not change with state (see docs/ui-layout-rules.md).
 */
export function reactPanel(def: Omit<PanelDef, "mount" | "slot" | "maxInstances"> & { slot?: PanelDef["slot"]; maxInstances?: number | null }, render: (api: PanelApi, instance?: PanelInstance) => ReactNode): PanelDef {
  return {
    slot: "own", maxInstances: 1, ...def,
    mount(container, api, instance) {
      const el = container as HTMLElement; const root = createRoot(el); const draw = () => root.render(<div style={{ position: "absolute", inset: 0, overflow: "auto", padding: "var(--nb-space-2)", boxSizing: "border-box", color: "var(--nb-fg)", font: "inherit", fontSize: "var(--nb-font-body)" }}>{render(api, instance)}</div>);
      draw(); const off = api.on(() => draw());
      return () => { off(); queueMicrotask(() => root.unmount()); };
    },
  };
}
