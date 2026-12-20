import { describe, it, expect, beforeEach } from "vitest";
import { cameraMapper, registerCameraOverlay, cameraOverlays, overlayState, setOverlayOn, setOverlayOpacity, setCameraView, cameraView, resetCameraOverlays } from "../src/cameraOverlay";

describe("camera overlay mapping", () => {
  beforeEach(() => resetCameraOverlays());
  it("maps image points into the fitted, mirrored picture", () => {
    const m = cameraMapper(320, 240, 640, 480, { mirror: true, rotate: 0 });
    expect(m.pt(0, 0)).toEqual([320, 0]); expect(m.pt(1, 1)).toEqual([0, 240]); expect(m.pt(0.5, 0.5)).toEqual([160, 120]);
    const n = cameraMapper(320, 240, 640, 480, { mirror: false, rotate: 0 }); expect(n.pt(0, 0)).toEqual([0, 0]); expect(n.pt(1, 1)).toEqual([320, 240]);
  });
  it("turns the picture clockwise and fits the turned picture inside the frame", () => {
    const m = cameraMapper(320, 240, 640, 480, { mirror: false, rotate: 90 }); // picture becomes 480 x 640, scale 240/640
    const [x, y] = m.pt(0, 0); expect(x).toBeCloseTo(160 + 90); expect(y).toBeCloseTo(120 - 120); // image top-left -> frame top-right of the turned picture
    const [x2, y2] = m.pt(1, 1); expect(x2).toBeCloseTo(160 - 90); expect(y2).toBeCloseTo(240);
    const r = cameraMapper(320, 240, 640, 480, { mirror: false, rotate: 180 }); expect(r.pt(0, 0)).toEqual([320, 240]);
  });
  it("keeps On/Off and opacity per layer and the view", () => {
    registerCameraOverlay({ id: "a", ja: "あ", en: "A", draw() {} }); registerCameraOverlay({ id: "b", ja: "い", en: "B", order: 1, draw() {} });
    expect(cameraOverlays().map((l) => l.id)).toEqual(["b", "a"]); expect(overlayState("a")).toEqual({ on: true, opacity: 0.8 });
    setOverlayOn("a", false); setOverlayOpacity("a", 2); expect(overlayState("a")).toEqual({ on: false, opacity: 1 }); expect(overlayState("b").on).toBe(true);
    setCameraView({ rotate: 90 }); expect(cameraView()).toEqual({ mirror: true, rotate: 90 });
  });
});
