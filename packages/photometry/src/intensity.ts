import type { Distribution } from "./distribution";
/** Luminous intensity on axis (cd) from a lux reading at 1 m (E = I / d²). */
export const candelaFromLux1m = (lux1m: number): number => lux1m;
/** Luminous intensity on axis (cd) from total flux (lm) and the beam's distribution: flux = I0 × solidAngle. */
export const candelaFromFlux = (lumens: number, d: Distribution): number => lumens / d.solidAngle;
export const fluxFromCandela = (cd0: number, d: Distribution): number => cd0 * d.solidAngle;
/** Illuminance (lx) on a surface: I(θ)/d² × cos(incidence). incidenceDeg = angle between surface normal and the light direction. */
export function illuminance(cd0: number, d: Distribution, distanceM: number, offAxisDeg: number, incidenceDeg = 0): number {
  if (!(distanceM > 0)) return 0; const c = Math.cos((incidenceDeg * Math.PI) / 180); if (c <= 0) return 0;
  return (cd0 * d.at(offAxisDeg)) / (distanceM * distanceM) * c;
}
