import type { PanelDef } from "../../core/src";
import { addGdtf } from "./library";
import type { PluginHost } from "./types";

interface El {
  textContent: string | null; type?: string; accept?: string; className?: string; style?: { display?: string };
  files?: ArrayLike<{ name: string; arrayBuffer(): Promise<ArrayBuffer> }>;
  appendChild(c: unknown): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void;
}
interface HostEl extends El { ownerDocument: { createElement(tag: string): El } }

/** "Fixtures" panel: load a .gdtf file; its DMX modes become node types in the add menu. */
export function makeFixturesPanel(host: PluginHost): PanelDef {
  return {
    id: "lighting.fixtures", title: "Fixtures", icon: "▤", slot: "side", minSize: { w: 200, h: 120 },
    mount(container) {
      const root = container as HostEl;
      const d = root.ownerDocument;
      const input = d.createElement("input"); input.type = "file"; input.accept = ".gdtf"; input.setAttribute("data-testid", "gdtf-input");
      const status = d.createElement("div"); status.setAttribute("data-testid", "gdtf-status");
      status.textContent = "GDTF ファイルを選ぶと、灯体のノードが追加されます / Choose a .gdtf file to add fixture nodes";
      root.appendChild(input); root.appendChild(status);
      input.addEventListener("change", () => {
        const f = input.files?.[0];
        if (!f) return;
        void f.arrayBuffer().then((buf) => {
          try { const names = addGdtf(host, new Uint8Array(buf)); status.textContent = `${f.name}: ${names.length} 件 / modes\n${names.join("\n")}`; }
          catch (e) { status.textContent = `読み込めませんでした / Could not read ${f.name}: ${String((e as Error).message)}`; }
        });
      });
      return () => { /* the elements are removed with the container */ };
    },
  };
}
