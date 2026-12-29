import { describe, it, expect } from "vitest";
import { poseState, poseSnapshot, applyPoseSnapshot } from "../../packages/actuator/src";
describe("poses are saved with the file", () => {
  it("a snapshot round-trips; a foreign or broken one is ignored", () => {
    const before = poseSnapshot(); poseState.clip = "直立:2:1"; const snap = JSON.parse(JSON.stringify(poseSnapshot()));
    poseState.clip = "x"; applyPoseSnapshot(snap); expect(poseState.clip).toBe("直立:2:1");
    applyPoseSnapshot({ lib: [{ name: "a", drives: [[1, 2]] }], clip: "q" }); expect(poseState.clip).toBe("直立:2:1");
    applyPoseSnapshot(undefined); applyPoseSnapshot("zzz"); expect(poseState.clip).toBe("直立:2:1");
    applyPoseSnapshot(before); expect(poseState.clip).toBe(before.clip);
  });
});
