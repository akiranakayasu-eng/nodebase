import type { PanelDef, Plugin } from "../../core/src";
import { dummyNodes } from "./nodes";
import { runSelfTest } from "./selftest";
export * from "./nodes";
export * from "./demo";
export * from "./selftest";

interface DomEl { textContent: string | null; style: Record<string, string>; disabled?: boolean; appendChild(c: DomEl): unknown; addEventListener(t: string, f: () => void): void; setAttribute(k: string, v: string): void }
interface DomHost extends DomEl { ownerDocument: { createElement(tag: string): DomEl } }

/** Self-test panel: runs every feature check and lists ✓/✗ with details. */
export const selfTestPanel: PanelDef = {
  id: "testlab.selftest", title: "セルフテスト / Self-test", slot: "side", maxInstances: 1, minSize: { w: 220, h: 120 },
  mount(container) {
    const host = container as DomHost; const doc = host.ownerDocument;
    const mk = (tag: string, text?: string) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; host.appendChild(e); return e; };
    const run = mk("button", "▶ 全機能テストを実行 / Run all checks"); run.setAttribute("data-testid", "selftest-run"); const summary = mk("div", "未実行 / not run"); summary.setAttribute("data-testid", "selftest-summary");
    const list = mk("div"); list.setAttribute("data-testid", "selftest-list");
    run.addEventListener("click", async () => {
      run.disabled = true; summary.textContent = "実行中… / running…";
      const res = await runSelfTest(); const fail = res.filter((r) => !r.ok).length;
      summary.textContent = `成功 ${res.length - fail} / 失敗 ${fail}`; summary.style.color = fail ? "#ff5a4d" : "#3ddc97";
      list.textContent = res.map((r) => `${r.ok ? "✓" : "✗"} ${r.name}${r.detail ? " — " + r.detail : ""} (${r.ms}ms)`).join("\n"); list.style.whiteSpace = "pre-wrap"; list.style.fontSize = "12px";
      run.disabled = false;
    });
    return () => {};
  },
};

export const testlabPlugin: Plugin = { id: "testlab", version: "0.0.1", requires: ["std"], name: "Test lab", description: "Dummy sources, a self-test panel and demo nodes for trying the editor.", register(host) { dummyNodes.forEach((n) => host.registerNodeType({ ...n, category: n.type.startsWith("debug.") ? "Test/Debug" : "Test/Dummy", tags: n.timeDependent ? ["timing"] : undefined })); host.registerPanel(selfTestPanel); } };
