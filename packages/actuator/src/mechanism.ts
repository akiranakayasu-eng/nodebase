// 並列に支える機構（platform）: 同じユニットを複数本、根元から外向きに傾けて立て、先端を 1 つの硬い部品に球関節でつなぐ。
// 部品の姿勢（回転）→各本の先端の動き→各本の 4 本の線の通電、を解く。アプリ名は入れない（首・頭などの名前はアプリ側）。
// Parallel platform: N identical units stand on a base circle, tilted outward, tips joined to ONE rigid body by ball joints.
// Small-angle (linear) solver. Unconfirmed: the unit bend (maxMm) and wire layout; see the design note in /mnt/project-files/robot-hand.
export interface PlatformDef {
  /** Number of units (3 for a neck). Placed every 360/n degrees starting at startDeg. */
  n: number; startDeg: number;
  /** Unit length (mm), radius of the root circle (mm), radius where the tips meet the body (mm). */
  lengthMm: number; rootRadiusMm: number; tipRadiusMm: number;
  /** Height of the body's rotation centre above the tip circle (mm). centre = a ball on a post (kind "center"). */
  centerHeightMm: number;
  /** "ball": the tip is a plain ball joint (the unit's length is fixed); "ball-slide": the tip also slides along the unit's axis. */
  tip: "ball" | "ball-slide";
  /** Bend of one unit at full drive (mm). */
  maxMm: number;
}
// Default = the first doll: head 40 mm across, 10 g or less (Akira 12/19) -> tip circle radius 20 mm. Provisional.
export const defaultPlatform: PlatformDef = { n: 3, startDeg: 90, lengthMm: 110, rootRadiusMm: 8, tipRadiusMm: 20, centerHeightMm: 15, tip: "ball-slide", maxMm: 13 };

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Frame of unit i: phi (angle on the circle), tilt (outward, rad), t (tangent), r (in the axial-radial plane, perpendicular to the axis), u (axis). */
export function legFrame(d: PlatformDef, i: number) {
  const phi = ((d.startDeg + (360 * i) / d.n) * Math.PI) / 180;
  const tilt = Math.atan2(d.tipRadiusMm - d.rootRadiusMm, d.lengthMm);
  const u: V3 = [Math.cos(phi) * Math.sin(tilt), Math.sin(phi) * Math.sin(tilt), Math.cos(tilt)];
  const t: V3 = [-Math.sin(phi), Math.cos(phi), 0];
  const r: V3 = [Math.cos(phi) * Math.cos(tilt), Math.sin(phi) * Math.cos(tilt), -Math.sin(tilt)];
  return { phi, tilt, u, t, r, tip: [d.tipRadiusMm * Math.cos(phi), d.tipRadiusMm * Math.sin(phi), -d.centerHeightMm] as V3 };
}

export interface PlatformResult {
  /** Per unit [t+, r+, t-, r-] wire drives 0..1 (wires on the t and r axes of that unit). */
  drive: number[][];
  /** Tip bends (mm) wanted per unit: [along t, along r]. */
  bendMm: [number, number][];
  /** true when some drive had to be cut to 1 (the pose is out of reach); `scale` is how much of the wanted pose is reached (<=1). */
  clipped: boolean; scale: number;
}

/** Wanted body rotation (radians; the first unit sits at +y (startDeg 90), so x = nod, y = tilt sideways, z = turn) -> drives. Rotation is about the centre point. */
export function solvePlatform(d: PlatformDef, rot: V3): PlatformResult {
  const bend: [number, number][] = [], need: number[] = [];
  for (let i = 0; i < d.n; i++) {
    const f = legFrame(d, i), disp = cross(rot, f.tip); // tip displacement when the body turns about its centre
    const along = d.tip === "ball-slide" ? 0 : dot(disp, f.u); // a plain ball joint cannot follow the axial part: it is an error we report, not a drive
    void along;
    bend.push([dot(disp, f.t), dot(disp, f.r)]);
    need.push(Math.max(Math.abs(bend[i][0]), Math.abs(bend[i][1])) / Math.max(d.maxMm, 1e-6));
  }
  const worst = Math.max(...need, 1e-9), scale = worst > 1 ? 1 / worst : 1;
  const drive = bend.map(([bt, br]) => {
    const t = (bt * scale) / d.maxMm, r = (br * scale) / d.maxMm;
    return [Math.max(0, t), Math.max(0, r), Math.max(0, -t), Math.max(0, -r)];
  });
  return { drive, bendMm: bend, clipped: worst > 1, scale };
}

/** For a plain ball tip the leg length is fixed, so a rotation about the centre also asks the tip to move along the axis; returns that mismatch (mm) per unit. */
export function axialMismatch(d: PlatformDef, rot: V3): number[] {
  return Array.from({ length: d.n }, (_, i) => { const f = legFrame(d, i); return dot(cross(rot, f.tip), f.u); });
}
