/** Beam distribution: relative intensity I(θ)/I(0) from the beam angle (50%) and field angle (10%). */
export type BeamType = "spot" | "wash" | "pc" | "fresnel" | "rectangle" | "glow";
/** Default field/beam ratio when only the beam angle is known (spot = steep edge, wash/PC/fresnel = soft). */
export const defaultFieldRatio: Record<BeamType, number> = { spot: 1.3, pc: 1.8, wash: 2.0, fresnel: 2.2, rectangle: 1.5, glow: 3 };

export interface BeamSpec { beamAngleDeg: number; fieldAngleDeg?: number; beamType?: BeamType }
export interface Distribution { /** relative intensity at off-axis angle (deg), 0..180 */ at(thetaDeg: number): number; /** ∫ I(θ)/I0 dΩ (sr): flux = I0 × this */ solidAngle: number }

const LN2 = Math.log(2), LN10 = Math.log(10);

/** I = exp(-(θ/s)^p) through (beam/2 → 50%) and (field/2 → 10%). p is large for a hard-edged spot. */
export function beamDistribution(spec: BeamSpec): Distribution {
  const b = spec.beamAngleDeg / 2;
  const f = (spec.fieldAngleDeg ?? spec.beamAngleDeg * defaultFieldRatio[spec.beamType ?? "spot"]) / 2;
  if (!(b > 0) || !(f > b)) throw new Error("photometry: need 0 < beamAngle < fieldAngle");
  const p = Math.log(LN10 / LN2) / Math.log(f / b), s = b / Math.pow(LN2, 1 / p);
  const at = (t: number) => (t >= 180 ? 0 : Math.exp(-Math.pow(Math.max(0, t) / s, p)));
  return { at, solidAngle: integrate(at) };
}

/** Table distribution (e.g. from IES): angles ascending in degrees, values any scale (normalised to the first). */
export function tableDistribution(anglesDeg: number[], values: number[]): Distribution {
  if (anglesDeg.length < 2 || anglesDeg.length !== values.length) throw new Error("photometry: bad table");
  const v0 = values[0] > 0 ? values[0] : Math.max(...values);
  const at = (t: number) => {
    if (t <= anglesDeg[0]) return values[0] / v0;
    const n = anglesDeg.length; if (t >= anglesDeg[n - 1]) return 0;
    let i = 1; while (anglesDeg[i] < t) i++;
    const k = (t - anglesDeg[i - 1]) / (anglesDeg[i] - anglesDeg[i - 1]);
    return (values[i - 1] + (values[i] - values[i - 1]) * k) / v0;
  };
  return { at, solidAngle: integrate(at) };
}

function integrate(at: (t: number) => number): number {
  const n = 3600; let sum = 0;
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) * 180) / n, r = (t * Math.PI) / 180; sum += at(t) * Math.sin(r); }
  return 2 * Math.PI * sum * ((180 / n) * Math.PI) / 180;
}

/** Minimal IES (LM-63) reader: averages the horizontal planes into one vertical profile. Returns null if unreadable. */
export function parseIes(text: string): { anglesDeg: number[]; candela: number[]; distribution: Distribution } | null {
  const lines = text.split(/\r?\n/); const ti = lines.findIndex((l) => /^TILT=/i.test(l.trim())); if (ti < 0) return null;
  let rest = lines.slice(ti + 1).join(" ");
  if (/^TILT=INCLUDE/i.test(lines[ti].trim())) return null; // tilt tables unsupported
  const nums = rest.trim().split(/[\s,]+/).map(Number); if (nums.some((x) => !Number.isFinite(x))) return null;
  const nV = nums[3], nH = nums[4]; if (!(nV > 1 && nH >= 1)) return null;
  let i = 13; const mult = nums[2];
  const va = nums.slice(i, i + nV); i += nV; i += nH; // horizontal angles skipped
  const cd = new Array(nV).fill(0);
  for (let h = 0; h < nH; h++) for (let v = 0; v < nV; v++) cd[v] += (nums[i + h * nV + v] * mult) / nH;
  if (cd.some((x) => !Number.isFinite(x))) return null;
  return { anglesDeg: va, candela: cd, distribution: tableDistribution(va, cd) };
}
