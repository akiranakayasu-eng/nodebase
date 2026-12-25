import { describe, it, expect, beforeEach } from "vitest";
import { acquireCamera, openCameras, setCameraQuality, cameraQuality, QUALITY } from "../src/cameraStream";
class Track { readyState = "live"; stopped = 0; stop() { this.readyState = "ended"; this.stopped++; } clone() { return new Track(); } }
class FakeStream { constructor(public tracks: Track[] = []) {} getVideoTracks() { return this.tracks; } getTracks() { return this.tracks; } }
beforeEach(() => { (globalThis as unknown as { MediaStream: unknown }).MediaStream = FakeStream; });
const opener = () => { const made: { base: FakeStream; asked: unknown[] } = { base: new FakeStream([new Track()]), asked: [] }; return { made, open: async (c: unknown) => { made.asked.push(c); return made.base as unknown as MediaStream; } }; };
describe("shared camera", () => {
  it("opens the device once for two readers; one letting go keeps the other's picture; the last one closes it", async () => {
    const o = opener(), a = await acquireCamera("cam", o.open), b = await acquireCamera("cam", o.open);
    expect(o.made.asked.length).toBe(1); expect(openCameras()).toEqual({ cam: 2 });
    expect(a.stream).not.toBe(b.stream);
    a.release(); expect(openCameras()).toEqual({ cam: 1 }); expect(b.stream.getTracks()[0].readyState).toBe("live"); expect(o.made.base.tracks[0].readyState).toBe("live");
    b.release(); expect(openCameras()).toEqual({}); expect(o.made.base.tracks[0].readyState).toBe("ended");
    a.release(); // twice is harmless
  });
  it("different cameras are different devices; a refused open is not kept", async () => {
    const o1 = opener(), o2 = opener(), a = await acquireCamera("x", o1.open), b = await acquireCamera("y", o2.open);
    expect(openCameras()).toEqual({ x: 1, y: 1 }); a.release(); b.release();
    await expect(acquireCamera("z", async () => { throw new Error("NotAllowedError"); })).rejects.toThrow("NotAllowedError"); expect(openCameras()).toEqual({});
  });
  it("opens again when the device was closed by someone else", async () => {
    const o = opener(), a = await acquireCamera("cam", o.open); o.made.base.tracks[0].stop(); const o2 = opener(), b = await acquireCamera("cam", o2.open);
    expect(o2.made.asked.length).toBe(1); a.release(); b.release();
  });
  it("asks the device for the chosen quality (ideal size and frame rate) when it opens", async () => {
    for (const q of ["low", "high", "standard"] as const) {
      setCameraQuality(q); expect(cameraQuality()).toBe(q);
      const o = opener(), a = await acquireCamera("q", o.open); const v = (o.made.asked[0] as { video: Record<string, { ideal: number }> }).video;
      expect([v.width.ideal, v.height.ideal, v.frameRate.ideal]).toEqual([QUALITY[q].width, QUALITY[q].height, QUALITY[q].frameRate]); a.release();
    }
  });
});
