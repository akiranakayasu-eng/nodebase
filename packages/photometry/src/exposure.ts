/** EV at ISO 100 for a camera: log2(N² / t) − log2(ISO / 100). */
export const ev100 = (aperture: number, shutterS: number, iso: number): number => Math.log2((aperture * aperture) / shutterS) - Math.log2(iso / 100);
/** Linear scene value (1 = white) for a diffuse surface of reflectance ρ lit by E lux, through a camera. Calibrated so an 18% card at E = 2.5·2^EV100 lux reads 0.18. */
export const exposeLux = (lux: number, reflectance: number, ev: number): number => (reflectance * lux) / (2.5 * Math.pow(2, ev));
/** The camera EV that renders a given illuminance as 18% grey (incident-light metering). */
export const evForLux = (lux: number): number => Math.log2(lux / 2.5);
export type ToneMap = "none" | "aces" | "filmic";
/** Tone map a linear value (≥0) to 0..1 (still linear light; encode afterwards). */
export function toneMap(x: number, kind: ToneMap = "aces"): number {
  const v = Math.max(0, x);
  if (kind === "none") return Math.min(1, v);
  if (kind === "aces") return Math.min(1, Math.max(0, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14))); // Narkowicz ACES fit
  const a = Math.max(0, v - 0.004); return Math.min(1, (a * (6.2 * a + 0.5)) / (a * (6.2 * a + 1.7) + 0.06)) ** 2.2; // Hejl-Burgess filmic, back to linear
}
