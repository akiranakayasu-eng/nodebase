import { describe, it, expect } from "vitest";
import { loadGraph, saveGraph, type Graph } from "../../packages/core/src";
import { setRoom, setCamera, choreoState } from "../../packages/choreo/src";
import { bindSettings } from "./settings";
import { APP_ID } from "./modes";

const empty = (): Graph => ({ schemaVersion: 2, plugins: [], nodes: [], edges: [], groups: [], assets: [] });
describe("Choreo settings live in graph.app and survive save / load, next to other apps' entries", () => {
  it("writes on change, keeps other apps' entries, and reads them back from a loaded file", () => {
    const g = empty(); g.app = { "other-app": { version: 9, keep: true } };
    const off = bindSettings(g);
    setRoom({ x: [0, 6.4], z: [0, 10], height: 3.6 }); setCamera({ pos: [3.2, 3.4, 0], yaw: 0.5, pitch: 0.7 });
    const saved = loadGraph(saveGraph(g)); expect((saved.app as Record<string, unknown>)["other-app"]).toEqual({ version: 9, keep: true });
    expect((saved.app as Record<string, { room: { x: number[] } }>)[APP_ID].room.x).toEqual([0, 6.4]);
    off(); setRoom(undefined); setCamera({ pos: [0, 0, 0], yaw: 0, pitch: 0 }); expect(choreoState().room).toBeUndefined();
    const g2 = loadGraph(saveGraph(g)); const off2 = bindSettings(g2); expect(choreoState().room?.x).toEqual([0, 6.4]); expect(choreoState().cam.pos).toEqual([3.2, 3.4, 0]); off2();
  });
  it("a file without the entry gives the defaults and does not write one until something changes", () => {
    const g = empty(); const off = bindSettings(g); expect(choreoState().room).toBeUndefined(); expect(g.app?.[APP_ID]).toBeUndefined(); off();
  });
});
