// 1 ユニットの動きのデザイン（少数の基本の形をつなぐ方式。手のグー・チョキ・パーの例え）: 名前の付いた「形（ポーズ）」を決め、形から形へ移る「手順（クリップ）」を一定時間で繰り返す。
// 出力は motionDrive と同じ形（節ごとの E,N,W,S の駆動 0〜1）。形の間は直線で移し、加速・減速（イーズ）は各ユニットの機械応答 tauMech が付ける（ここでは作らない）。
// Motion design for ONE unit, hand "rock-paper-scissors" style: named poses (a drive per segment) and a clip that goes from pose to pose and loops over a fixed time.
// The output has the same layout as motionDrive (E,N,W,S per segment). Moves between poses are linear; the ease (acceleration/deceleration) is the unit's own tauMech, not made here.

export interface Pose { name: string; /** per segment [E,N,W,S] drive 0..1 */ drives: number[][] }
export interface ClipStep { pose: string; /** seconds to move to this pose from the previous one */ moveS: number; /** seconds to stay in it */ holdS: number }
export interface Clip { steps: ClipStep[]; /** the loop returns from the last step to the first within moveS of the first step */ loop: boolean }

const seg = (e: number, n: number, w: number, s: number): number[] => [e, n, w, s];
/** Example poses for a 3-segment tentacle (design starting points, NOT measured: edit them): straight, every segment bent toward E, and an S curve (E, W, E). */
export const presetPoses: Pose[] = [
  { name: "直立 / Straight", drives: [seg(0, 0, 0, 0), seg(0, 0, 0, 0), seg(0, 0, 0, 0)] },
  { name: "E に曲げる / Bend E", drives: [seg(1, 0, 0, 0), seg(1, 0, 0, 0), seg(1, 0, 0, 0)] },
  { name: "S 字 / S-curve", drives: [seg(1, 0, 0, 0), seg(0, 0, 1, 0), seg(1, 0, 0, 0)] },
];

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export function poseByName(lib: Pose[], name: string): Pose | undefined {
  const k = name.trim(); return lib.find((p) => p.name === k) ?? lib.find((p) => p.name.split(" / ").some((x) => x === k));
}
/** "直立:0.5:1, S 字:0.5:1" -> steps (pose:moveS:holdS). Bad pieces and unknown poses are skipped. */
export function parseClip(s: string, lib: Pose[]): ClipStep[] {
  const out: ClipStep[] = [];
  for (const part of String(s ?? "").split(",")) {
    const m = part.trim().match(/^(.+?)\s*:\s*(-?[\d.]+)\s*:\s*(-?[\d.]+)$/); if (!m) continue;
    const p = poseByName(lib, m[1]); const mv = +m[2], hd = +m[3];
    if (p && Number.isFinite(mv) && Number.isFinite(hd) && mv >= 0 && hd >= 0) out.push({ pose: p.name, moveS: mv, holdS: hd });
  }
  return out;
}
export const clipLengthS = (steps: ClipStep[]): number => steps.reduce((a, x) => a + x.moveS + x.holdS, 0);

const drivesOf = (p: Pose | undefined, segments: number): Float32Array => { const o = new Float32Array(segments * 4); if (p) for (let s = 0; s < segments; s++) for (let w = 0; w < 4; w++) o[s * 4 + w] = clamp01(p.drives[s]?.[w] ?? 0); return o; };

/** The drive (segments*4) at time t. Inside a step: moving linearly from the previous pose (the last pose when looping, the first pose itself at the start of a one-shot clip), then holding. After a one-shot clip the last pose is held. */
export function clipDrive(t: number, steps: ClipStep[], lib: Pose[], segments: number, loop = true): Float32Array {
  const seg = Math.max(1, Math.round(segments));
  if (!steps.length) return new Float32Array(seg * 4);
  const total = clipLengthS(steps), find = (n: string) => poseByName(lib, n);
  let tt = loop && total > 0 ? ((t % total) + total) % total : Math.max(0, t);
  const at = (i: number) => drivesOf(find(steps[i].pose), seg);
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i], len = st.moveS + st.holdS;
    if (tt < len || (!loop && i === steps.length - 1)) {
      const to = at(i);
      if (tt >= st.moveS || st.moveS === 0) return to;
      const from = i > 0 ? at(i - 1) : loop ? at(steps.length - 1) : to, k = tt / st.moveS, out = new Float32Array(to.length);
      for (let j = 0; j < out.length; j++) out[j] = from[j] + (to[j] - from[j]) * k;
      return out;
    }
    tt -= len;
  }
  return at(steps.length - 1);
}

/** The worst time any one wire stays above `on` (default 0.05) in a row over one loop, in seconds: the PIC has no protection, so keep it short (the paper uses 2 s). */
export function longestOnS(steps: ClipStep[], lib: Pose[], segments: number, dt = 0.02, on = 0.05): number {
  const total = clipLengthS(steps); if (total <= 0) return 0;
  const n = Math.max(1, Math.round(segments)) * 4, run = new Array(n).fill(0); let worst = 0;
  for (let pass = 0; pass < 2; pass++) for (let t = 0; t < total; t += dt) { const d = clipDrive(t, steps, lib, segments, true); for (let j = 0; j < n; j++) { run[j] = d[j] > on ? run[j] + dt : 0; if (pass && run[j] > worst) worst = run[j]; } }
  return worst;
}
