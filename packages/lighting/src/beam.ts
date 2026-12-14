// 3D ビューの核（描画しない純粋な計算）: 灯体の属性値 → 向き・色・明るさ。
// Core of the 3D view (pure math, no rendering): attribute values -> direction, colour, intensity.
import type { GdtfMode } from "../../gdtf/src/types";
import { channelFor } from "../../gdtf/src/index";

export interface BeamState {
  /** 単位ベクトル。pan=0・tilt=0 で真下（0,-1,0）、tilt を増やすと +z 側へ倒れる。 / Unit vector; straight down at pan=0, tilt=0. */
  direction: [number, number, number];
  color: [number, number, number]; // 0..1
  intensity: number; // 0..1
  panDeg: number;
  tiltDeg: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/** 0..1 -> degrees using the channel function's physical range (default pan 540°, tilt 270°). */
function degrees(mode: GdtfMode, attribute: string, v: number, fallbackRange: number): number {
  const ch = channelFor(mode, attribute);
  const fn = ch?.channel.functions.find((f) => f.attribute === attribute);
  const from = fn?.physicalFrom ?? -fallbackRange / 2;
  const to = fn?.physicalTo ?? fallbackRange / 2;
  return from + clamp01(v) * (to - from);
}

export function beamState(mode: GdtfMode, values: Record<string, number | undefined>): BeamState {
  const get = (a: string, d = 0) => (typeof values[a] === "number" ? (values[a] as number) : d);
  const panDeg = degrees(mode, "Pan", get("Pan", 0.5), 540);
  const tiltDeg = degrees(mode, "Tilt", get("Tilt", 0.5), 270);
  const p = (panDeg * Math.PI) / 180;
  const t = (tiltDeg * Math.PI) / 180;
  // 真下から tilt だけ倒し、pan だけ縦軸まわりに回す / start straight down, tilt, then rotate around the vertical axis
  const direction: [number, number, number] = [Math.sin(t) * Math.sin(p), -Math.cos(t), Math.sin(t) * Math.cos(p)];
  const dim = mode.channels.some((c) => c.attribute === "Dimmer") ? clamp01(get("Dimmer", 0)) : 1;
  const hasRgb = ["ColorAdd_R", "ColorAdd_G", "ColorAdd_B"].some((a) => channelFor(mode, a));
  const color: [number, number, number] = hasRgb
    ? [clamp01(get("ColorAdd_R")), clamp01(get("ColorAdd_G")), clamp01(get("ColorAdd_B"))]
    : [1, 1, 1];
  return { direction, color, intensity: dim, panDeg, tiltDeg };
}
