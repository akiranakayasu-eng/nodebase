// Exposure and ambient plan for the 3D stage view. Pure (no three, no DOM) so it is testable. / 3D 舞台ビューの露出と環境光の計画（純関数）。
import { illuminance, beamDistribution, evForLux, type Distribution, type BeamType } from "@nodebase/photometry";
import { lightDirection, floorHit, type StageLight, type StageLook } from "@nodebase/lighting";

/** A fixture for the 3D view: the 2D scene's fields plus its photometry. */
export interface Stage3DLight extends StageLight {
  /** on-axis luminous intensity at full (cd). Default 20000. The look's intensity (0..1) scales it. */
  candela?: number;
  /** field angle (10 %) in degrees; default from the beam type's usual ratio */
  fieldDeg?: number; beamType?: BeamType;
  /** a measured / table distribution (e.g. from IES); wins over beam and field */
  distribution?: Distribution;
  /** light-emitting size of a "panel" in metres (width, height), default 0.95 × 0.24 */
  sizeM?: [number, number];
  /** false = this fixture casts no shadow (cheap) */
  shadow?: boolean;
}
export interface Stage3DScene { room: import("@nodebase/lighting").StageRoom; lights: Stage3DLight[]; people?: import("@nodebase/lighting").StagePerson[]; selected?: string | null; /** what to write beside each fixture (default both) */ labels?: "number" | "name" | "both" | "none"; /** accepted so a 2D scene can be passed as is (haze arrives in stage 2) */ haze?: number }

/** "physical" = a camera at a fixed EV (what a photo shows, so dark when lights are dim). "readable" = auto exposure and a lifted ambient so pools and shapes can be read while designing. */
export type DisplayMode = "physical" | "readable";
export interface DisplayOptions {
  mode: DisplayMode;
  /** physical: camera EV (ISO 100), default 8 (an 18 % card at ≈ 640 lx reads mid grey) */
  ev?: number;
  /** readable: stops added over the auto exposure, default 1.5 */
  readableStops?: number;
  /** work-light spill on everything, in lux (physical default 2) */
  ambientLux?: number;
  shadows?: boolean;
}
export const DEFAULT_CANDELA = 20000;

export function lightDistribution(l: Stage3DLight): Distribution {
  return l.distribution ?? beamDistribution({ beamAngleDeg: Math.min(170, l.beamDeg ?? l.beam ?? 30), fieldAngleDeg: l.fieldDeg, beamType: l.beamType });
}

/** Floor illuminance (lux) at the centre of each lit fixture's beam, with its current look. */
export function floorPeaks(scene: Stage3DScene, looks: Record<string, StageLook | undefined>): number[] {
  const out: number[] = [];
  for (const l of scene.lights) {
    const a = looks[l.id]?.intensity ?? 0; if (!(a > 0)) continue;
    const d = lightDirection(l); if (d[1] > -0.2) continue;
    const hit = floorHit(l.position, d), dist = Math.hypot(hit[0] - l.position[0], hit[1] - l.position[1], hit[2] - l.position[2]);
    const incidence = (Math.acos(Math.min(1, -d[1])) * 180) / Math.PI;
    out.push(illuminance((l.candela ?? DEFAULT_CANDELA) * Math.min(1, a), lightDistribution(l), dist, 0, incidence));
  }
  return out;
}
/** The brightest pool's lux. */
export const floorPeakLux = (scene: Stage3DScene, looks: Record<string, StageLook | undefined>): number => Math.max(0, ...floorPeaks(scene, looks));

/** The camera EV and ambient (lux) to render with. */
export function planDisplay(scene: Stage3DScene, looks: Record<string, StageLook | undefined>, o: DisplayOptions): { ev: number; ambientLux: number; peakLux: number } {
  const peaks = floorPeaks(scene, looks).sort((a, b) => a - b), peakLux = peaks.length ? peaks[peaks.length - 1] : 0;
  if (o.mode === "physical") return { ev: o.ev ?? 8, ambientLux: o.ambientLux ?? 2, peakLux };
  // readable: expose for a typical pool (the median of the lit fixtures), not the hottest one, so one close fixture does not make every other pool dim; the ambient stays low so pools keep their outline
  const typical = peaks.length ? peaks[Math.floor((peaks.length - 1) / 2)] : 0, base = typical > 1 ? evForLux(typical) : 6; // nothing lit: a fixed dim view
  return { ev: base - (o.readableStops ?? 1.5), ambientLux: o.ambientLux ?? Math.max(2, typical * 0.03), peakLux };
}
/** three's toneMappingExposure for a camera EV: an 18 % card at 2.5·2^EV lux reads 0.18 (same calibration as @nodebase/photometry exposeLux; three outputs ρE/π). */
export const exposureForEv = (ev: number): number => Math.PI / (2.5 * Math.pow(2, ev));
