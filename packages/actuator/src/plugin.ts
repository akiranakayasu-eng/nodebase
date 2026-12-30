import { broadcast, type NodeTypeDef, type Plugin, type PluginHost } from "../../core/src";
import { defaultSmaParams, newSmaState, stepSma, type SmaState } from "./thermal";
import { jointTip } from "./joint";
import { jointTip4 } from "./bend4";
import { surfacePoints, surfaceKinds, type SurfaceKind } from "./surfaces";
import { clipDrive, parseClip } from "./poses";
import { poseState, posePanel, poseViewPanel } from "./posepanel";
import { motionDrive, motionKinds, parseKeys, sampleTrack, type MotionKind } from "./motion";
import { createSwarm, defaultUnitDef, type Swarm, type UnitDef } from "./unit";
import { packChannels4 } from "./channels";
import { driveGraphPanel } from "./drivegraph";
import { maskDrive } from "./wiremask";
import { lfoDrive, pickPattern } from "./lfo";
import { packFrames, publishFrames, realizeDrive, requestZeroFrames, sessionArm, sessionGo, LIMITS } from "./dmx";
import { legTip } from "./leg";
import { gridPositions, rippleValue } from "./layout";
import { trainPanel } from "./panels";
import { benchPanel } from "./bench";
import { swarmViewPanel, swarm3dPanel } from "./swarmview";
import { unitDesignPanel, unitDesignViewPanel } from "./unitdesign";
import { tubeSimPanel, tubeViewPanel } from "./tubesim";
import { arrayPanel } from "./arraypanel";
import { tube3dPanel } from "./tube3d";
import { defaultPlatform, solvePlatform } from "./mechanism";
import { mlpForward, paramCount } from "./mlp";
import { SendGuard } from "./virtualrig";
import { liveOutputPanel } from "./livepanel";

const asBundle = (v: unknown): Float32Array => (v instanceof Float32Array ? v : Float32Array.of((v as number) ?? 0));
const bun = (name: string, def?: unknown) => ({ name, type: "bundle" as const, default: def });

const sma: NodeTypeDef = {
  type: "actuator.sma",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("x"), bun("ue"), bun("locked")],
  params: [],
  timeDependent: true,
  evaluate(c) {
    const d = asBundle(c.inputs.drive);
    const st = (c.state.items as SmaState[] | undefined) ?? [];
    c.state.items = st;
    while (st.length < d.length) st.push(newSmaState());
    const x = new Float32Array(d.length), ue = new Float32Array(d.length), lk = new Float32Array(d.length);
    for (let i = 0; i < d.length; i++) {
      const r = stepSma(st[i], d[i], c.dt, defaultSmaParams);
      x[i] = r.x; ue[i] = r.ue; lk[i] = r.locked ? 1 : 0;
    }
    c.outputs.x = x; c.outputs.ue = ue; c.outputs.locked = lk;
  },
};

const joint4: NodeTypeDef = {
  type: "actuator.joint4",
  inputs: () => ["e", "n", "w", "s"].map((k) => bun(k, Float32Array.of(0))),
  outputs: () => [bun("tipX"), bun("tipY")],
  // maxMm: rough estimate from one video (11-20 mm, uncertainty +-30-50%), unconfirmed / 動画 1 本からの概算（未確認）
  params: [{ name: "maxMm", default: 13, min: 0, unit: "mm" }],
  evaluate(c) {
    const xs = ["e", "n", "w", "s"].map((k) => asBundle(c.inputs[k]));
    const n = Math.max(...xs.map((x) => x.length));
    const tx = new Float32Array(n), ty = new Float32Array(n), g = (x: Float32Array, i: number) => x[x.length === 1 ? 0 : i] ?? 0;
    for (let i = 0; i < n; i++) [tx[i], ty[i]] = jointTip4(g(xs[0], i), g(xs[1], i), g(xs[2], i), g(xs[3], i), c.params.maxMm as number);
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const swarmNode: NodeTypeDef = {
  type: "actuator.swarm",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("tipX"), bun("tipY"), bun("x"), bun("locked"), bun("posX"), bun("posY"), bun("posZ"), bun("nx"), bun("ny"), bun("nz")],
  // One unit DEFINITION (segments, bend, thermal) shared by `count` tentacles on a grid: edit a parameter and every tentacle follows (state is kept unless the structure changes).
  // maxMm is an unconfirmed rough estimate / 曲げ量は未確認の概算
  params: [
    { name: "count", default: 1000, min: 1, unit: "本" }, { name: "cols", default: 40, min: 1 }, { name: "segments", default: 1, min: 1 }, { name: "segLenMm", default: 110, min: 1, unit: "mm" }, { name: "diaMm", default: 5, min: 0.5, unit: "mm" }, { name: "wireCount", default: 4, min: 2, max: 8 },
    { name: "maxMm", default: 13, min: 0, unit: "mm" }, { name: "tauOn", default: 1, min: 0.05, unit: "s" }, { name: "tauOff", default: 1, min: 0.05, unit: "s" }, { name: "tauMech", default: 0.25, min: 0, unit: "s" }, { name: "wireOffsetMm", default: 1.5, min: 0.2, unit: "mm" }, { name: "epsPct", default: 4, min: 0, unit: "%" },
    { name: "variation", default: 0, min: 0 }, { name: "seed", default: 1, min: 0 }, { name: "surface", default: 0, min: 0, max: 2 }, // 0 plane / 1 wave / 2 bunny
  ],
  timeDependent: true,
  evaluate(c) {
    const P = c.params as Record<string, number>, count = Math.max(1, Math.round(P.count)), cols = Math.max(1, Math.round(P.cols));
    const wc = Math.max(2, Math.min(8, Math.round(P.wireCount ?? 4)));
    const def: UnitDef = { ...defaultUnitDef, segments: Math.max(1, Math.round(P.segments)), maxMm: P.maxMm, tauOn: P.tauOn, tauOff: P.tauOff, tauMech: P.tauMech ?? 0.25, segLenMm: P.segLenMm ?? 110, diaMm: P.diaMm ?? 5, ...(wc === 4 ? {} : { wires: Array.from({ length: wc }, (_, k) => (360 * k) / wc) }) };
    const kind: SurfaceKind = surfaceKinds[Math.max(0, Math.min(2, Math.round(P.surface)))];
    const key = `${count}|${cols}|${P.variation}|${P.seed}|${kind}`;
    const st = c.state as { swarm?: Swarm; key?: string; pts?: ReturnType<typeof surfacePoints> };
    if (!st.swarm || st.key !== key) {
      const pts = st.pts = surfacePoints(kind, count, cols), m = pts.x.length; // the bunny has at most 4000 points
      st.swarm = createSwarm(Array.from({ length: m }, (_, i) => ({ unit: def.id, x: pts.x[i], y: pts.y[i], z: pts.z[i] })), [def], { seed: P.seed, variation: P.variation }); st.key = key;
    }
    st.swarm.setDef(def); // a definition edit reaches every tentacle
    let drv = maskDrive(asBundle(c.inputs.drive)); const per = def.segments * 4;
    if (drv.length === per && st.swarm.count > 1) { const t = new Float32Array(per * st.swarm.count); for (let i = 0; i < st.swarm.count; i++) t.set(drv, i * per); drv = t; } // one unit's drive is repeated for every tentacle
    const r = st.swarm.step(drv, c.dt);
    c.outputs.tipX = r.tipX; c.outputs.tipY = r.tipY; c.outputs.x = r.x; c.outputs.locked = r.locked; const q = st.pts!; c.outputs.posX = q.x; c.outputs.posY = q.y; c.outputs.posZ = q.z; c.outputs.nx = q.nx; c.outputs.ny = q.ny; c.outputs.nz = q.nz;
  },
};

const wave4: NodeTypeDef = {
  type: "actuator.wave4",
  inputs: () => [],
  outputs: () => [bun("drive")],
  // A travelling wave over a surface: the tip of each tentacle circles with a phase set by its place. Four wires per tentacle (E,N,W,S), each on for about half a period.
  // count / cols / surface must match the actuator.swarm it drives (the places come from the same surface rule, so there is no wire from the swarm back to this node).
  params: [{ name: "count", default: 1000, min: 1, unit: "本" }, { name: "cols", default: 40, min: 1 }, { name: "surface", default: 0, min: 0, max: 2 },
    { name: "periodS", default: 4, min: 0.5, unit: "s" }, { name: "wavelength", default: 0.5, min: 0.02 }, { name: "angleDeg", default: 0, unit: "°" }, { name: "amount", default: 1, min: 0 }, { name: "segments", default: 1, min: 1 }],
  timeDependent: true,
  evaluate(c) {
    const P = c.params as Record<string, number>, seg = Math.max(1, Math.round(P.segments)), kind: SurfaceKind = surfaceKinds[Math.max(0, Math.min(2, Math.round(P.surface)))];
    const st = c.state as { key?: string; pts?: ReturnType<typeof surfacePoints> }, key = `${P.count}|${P.cols}|${kind}`;
    if (!st.pts || st.key !== key) { st.pts = surfacePoints(kind, Math.max(1, Math.round(P.count)), Math.max(1, Math.round(P.cols))); st.key = key; }
    const xs = st.pts.x, zs = st.pts.z, n = xs.length, th = (P.angleDeg * Math.PI) / 180, kx = Math.cos(th) / P.wavelength, kz = Math.sin(th) / P.wavelength, w = 1 / P.periodS;
    const out = new Float32Array(n * seg * 4);
    for (let i = 0; i < n; i++) {
      const ph = 2 * Math.PI * (kx * xs[i] + kz * zs[i] - w * c.time), co = Math.cos(ph), si = Math.sin(ph);
      for (let sg = 0; sg < seg; sg++) { const o = (i * seg + sg) * 4; out[o] = Math.max(0, co) * P.amount; out[o + 1] = Math.max(0, si) * P.amount; out[o + 2] = Math.max(0, -co) * P.amount; out[o + 3] = Math.max(0, -si) * P.amount; }
    }
    c.outputs.drive = out;
  },
};

const motionNode: NodeTypeDef = {
  type: "actuator.motion",
  inputs: () => [],
  outputs: () => [bun("drive")],
  // One unit's motion design (1/2/3 segments). kind: 0 bend & release, 1 circle, 2 travelling circle (lag between segments), 3 whip. Feed `drive` to actuator.swarm (it is repeated for every tentacle).
  params: [{ name: "kind", default: 0, min: 0, max: 3 }, { name: "segments", default: 1, min: 1, max: 3 }, { name: "periodS", default: 4, min: 0.2, unit: "s" }, { name: "angleDeg", default: 0, unit: "°" }, { name: "amount", default: 1, min: 0, max: 1 }, { name: "lagS", default: 0.5, min: 0, unit: "s" }],
  timeDependent: true,
  evaluate(c) {
    const P = c.params as Record<string, number>;
    c.outputs.drive = motionDrive(c.time, { kind: motionKinds[Math.max(0, Math.min(3, Math.round(P.kind)))] as MotionKind, periodS: P.periodS, angleDeg: P.angleDeg, amount: P.amount, segments: P.segments, lagS: P.lagS });
  },
};

const lfo4Node: NodeTypeDef = {
  type: "actuator.lfo4",
  inputs: () => [],
  outputs: () => [bun("drive")],
  // One unit's voltage pattern from an LFO (TouchDesigner LFO CHOP style): wave 0 sine / 1 gaussian / 2 triangle / 3 ramp / 4 square / 5 pulse. phaseE..S shift each wire in cycles (E 0, N .75, W .5, S .25 = a circle in the order E→N→W→S like the unit motion; W = .5 with gainN = gainS = 0 = a back-and-forth E–W). Feed `drive` to actuator.swarm; mix patterns with std.mix and a timeline value track.
  params: [{ name: "wave", default: 0, min: 0, max: 5 }, { name: "freq", default: 0.25, min: 0, unit: "Hz" }, { name: "amp", default: 0.5, min: 0, max: 1 }, { name: "offset", default: 0.5, min: 0, max: 1 }, { name: "bias", default: 0.5, min: 0, max: 1 }, { name: "phase", default: 0 }, { name: "phaseE", default: 0 }, { name: "phaseN", default: 0.75 }, { name: "phaseW", default: 0.5 }, { name: "phaseS", default: 0.25 }, { name: "gainE", default: 1, min: 0 }, { name: "gainN", default: 1, min: 0 }, { name: "gainW", default: 1, min: 0 }, { name: "gainS", default: 1, min: 0 }, { name: "segments", default: 1, min: 1, max: 3 }, { name: "play", default: 1, min: 0, max: 1 }],
  timeDependent: true,
  evaluate(c) { const P = c.params as Record<string, number>; c.outputs.drive = lfoDrive(c.time, { wave: P.wave, freq: P.freq, amp: P.amp, offset: P.offset, bias: P.bias, phase: P.phase, wirePhase: [P.phaseE, P.phaseN, P.phaseW, P.phaseS], wireGain: [P.gainE ?? 1, P.gainN ?? 1, P.gainW ?? 1, P.gainS ?? 1], segments: P.segments, play: P.play }); },
};

const pattern4Node: NodeTypeDef = {
  type: "actuator.pattern4",
  inputs: () => [bun("a", Float32Array.of(0)), bun("b", Float32Array.of(0)), bun("c", Float32Array.of(0)), bun("d", Float32Array.of(0)), bun("sel", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  // Pattern slots 1–4 (a–d): `sel` 0..3 picks a slot; a value between two slots is a cross-fade between them (a value track of the Show timeline drives `sel`, so the keys' easing is the fade).
  params: [],
  timeDependent: true,
  evaluate(c) { c.outputs.drive = pickPattern([asBundle(c.inputs.a), asBundle(c.inputs.b), asBundle(c.inputs.c), asBundle(c.inputs.d)], asBundle(c.inputs.sel)[0] ?? 0); },
};

const driveSwitchNode: NodeTypeDef = {
  type: "actuator.driveswitch",
  inputs: () => [bun("a", Float32Array.of(0)), bun("b", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  // `sel` 0 passes input a (the show), 1 passes input b (one unit's motion from the Motion mode; the swarm repeats it for every tentacle). It never mixes the two.
  params: [{ name: "sel", default: 0, min: 0, max: 1 }],
  evaluate(c) { const a = asBundle(c.inputs.a), b = asBundle(c.inputs.b); c.outputs.drive = (Number(c.params.sel) >= 0.5 && b.length > 1) ? b : a; },
};

const unitMotionNode: NodeTypeDef = {
  type: "actuator.unitmotion",
  inputs: () => [],
  outputs: () => [bun("drive")],
  // One unit's motion from named poses (グー・チョキ・パー方式): the clip text "pose:move s:hold s, ..." of the Poses panel, looped. Feed `drive` to actuator.swarm.
  params: [{ name: "segments", default: 1, min: 1, max: 3 }, { name: "loop", default: 1, min: 0, max: 1 }],
  timeDependent: true,
  evaluate(c) { const P = c.params as Record<string, number>; c.outputs.drive = clipDrive(c.time, parseClip(poseState.clip, poseState.lib), poseState.lib, P.segments, P.loop >= 0.5); },
};

const trackNode: NodeTypeDef = {
  type: "actuator.track",
  inputs: () => [],
  outputs: () => [bun("value")],
  // A value over time from keyframes "time:value, time:value, ..." (linear). maxValue is a cap that is never exceeded; loopS repeats it.
  params: [{ name: "keys", default: "0:0, 0.5:1, 2:1, 2.5:0" }, { name: "loopS", default: 4, min: 0, unit: "s" }, { name: "maxValue", default: 1, min: 0, max: 1 }],
  timeDependent: true,
  evaluate(c) { c.outputs.value = Float32Array.of(sampleTrack({ keys: parseKeys(String(c.params.keys)), loopS: c.params.loopS as number, maxValue: c.params.maxValue as number }, c.time)); },
};

// Parallel platform (e.g. a neck): body rotation in degrees -> drives of n units (4 values each, unit-major: feed an actuator.swarm with count n). See mechanism.ts. Poses out of reach are scaled back (output "reach" < 1).
const platformNode: NodeTypeDef = {
  type: "actuator.platform",
  inputs: () => [bun("nod", Float32Array.of(0)), bun("tilt", Float32Array.of(0)), bun("turn", Float32Array.of(0))],
  outputs: () => [bun("drive"), bun("reach")],
  params: [
    { name: "nodDeg", default: 0, min: -60, max: 60, unit: "°" }, { name: "tiltDeg", default: 0, min: -60, max: 60, unit: "°" }, { name: "turnDeg", default: 0, min: -90, max: 90, unit: "°" },
    { name: "n", default: 3, min: 3, max: 6 }, { name: "tipRadiusMm", default: 20, min: 5, unit: "mm" }, { name: "centerHeightMm", default: 15, min: 0, unit: "mm" }, { name: "maxMm", default: 13, min: 0, unit: "mm" },
  ],
  evaluate(c) {
    const P = c.params as Record<string, number>, rad = Math.PI / 180, g = (k: string) => (c.inputs[k] as Float32Array | undefined)?.[0] ?? 0;
    const def = { ...defaultPlatform, n: Math.round(P.n), tipRadiusMm: P.tipRadiusMm, centerHeightMm: P.centerHeightMm, maxMm: P.maxMm };
    const r = solvePlatform(def, [(P.nodDeg + g("nod")) * rad, (P.tiltDeg + g("tilt")) * rad, (P.turnDeg + g("turn")) * rad]);
    c.outputs.drive = Float32Array.from(r.drive.flat()); c.outputs.reach = Float32Array.of(r.scale);
  },
};

const joint: NodeTypeDef = {
  type: "actuator.joint",
  inputs: () => [bun("a", Float32Array.of(0)), bun("b", Float32Array.of(0)), bun("c", Float32Array.of(0))],
  outputs: () => [bun("tipX"), bun("tipY")],
  params: [{ name: "maxMm", default: 20, min: 0, unit: "mm" }],
  evaluate(c) {
    const [a0, b0] = broadcast(asBundle(c.inputs.a), asBundle(c.inputs.b));
    const [a, c0] = broadcast(a0, asBundle(c.inputs.c));
    const [b, c1] = broadcast(b0, c0);
    const n = Math.max(a.length, b.length, c1.length);
    const tx = new Float32Array(n), ty = new Float32Array(n);
    for (let i = 0; i < n; i++) [tx[i], ty[i]] = jointTip(a[i], b[i], c1[i], c.params.maxMm as number);
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const pack10: NodeTypeDef = {
  type: "actuator.pack10",
  inputs: () => ["a", "b", "c", "led", "dir", "strength"].map((n) => bun(n, Float32Array.of(0))),
  outputs: () => [{ name: "slots", type: "slots" as const }],
  params: [],
  evaluate(c) {
    const names = ["a", "b", "c", "led", "dir", "strength"];
    const ins = names.map((n) => asBundle(c.inputs[n]));
    const n = Math.max(...ins.map((v) => v.length));
    const out = new Float32Array(10 * n);
    for (let i = 0; i < n; i++) {
      const v = ins.map((b) => (b.length === 1 ? b[0] : b[i]));
      // clamp to 0..255 like packChannels10 (kept inline: Float32 output)
      for (let k = 0; k < 6; k++) out[i * 10 + k] = Math.max(0, Math.min(255, Math.round(v[k])));
    }
    c.outputs.slots = out;
  },
};

const policy: NodeTypeDef = {
  type: "actuator.policy",
  inputs: () => [bun("obs", Float32Array.of(0))],
  outputs: () => [bun("action")],
  params: [{ name: "sizes", default: [7, 16, 3] }, { name: "weights", default: [] }],
  evaluate(c) {
    const sizes = c.params.sizes as number[];
    const w = c.params.weights as number[];
    // Untrained policy (no weights yet): output zeros instead of throwing.
    const need = paramCount(sizes);
    if (!w || w.length !== need) { c.outputs.action = new Float32Array(sizes[sizes.length - 1]); return; }
    c.outputs.action = mlpForward(sizes, w, asBundle(c.inputs.obs));
  },
};

const leg2: NodeTypeDef = {
  type: "actuator.leg2",
  inputs: () => ["j1a", "j1b", "j1c", "j2a", "j2b", "j2c"].map((n) => bun(n, Float32Array.of(0))),
  outputs: () => [bun("tipX"), bun("tipY")],
  params: [{ name: "maxMm1", default: 20, min: 0, unit: "mm" }, { name: "maxMm2", default: 20, min: 0, unit: "mm" }],
  evaluate(c) {
    const ins = ["j1a", "j1b", "j1c", "j2a", "j2b", "j2c"].map((n) => asBundle(c.inputs[n]));
    const n = Math.max(...ins.map((v) => v.length));
    const at = (k: number, i: number) => (ins[k].length === 1 ? ins[k][0] : ins[k][i]);
    const tx = new Float32Array(n), ty = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      [tx[i], ty[i]] = legTip([at(0, i), at(1, i), at(2, i)], [at(3, i), at(4, i), at(5, i)], c.params.maxMm1 as number, c.params.maxMm2 as number);
    }
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const spider8: NodeTypeDef = {
  type: "actuator.spider8",
  inputs: () => [bun("wires", new Float32Array(48)), bun("led", Float32Array.of(0))],
  outputs: () => [{ name: "slots", type: "slots" as const }, bun("tipX"), bun("tipY")],
  params: [],
  evaluate(c) {
    const w = asBundle(c.inputs.wires), led = asBundle(c.inputs.led);
    const slots = new Float32Array(64), tx = new Float32Array(8), ty = new Float32Array(8);
    const wv = (i: number) => (i < w.length ? w[i] : 0);
    for (let leg = 0; leg < 8; leg++) {
      const v = [0, 1, 2, 3, 4, 5].map((k) => wv(leg * 6 + k));
      for (let seg = 0; seg < 2; seg++) {
        const k = leg * 2 + seg;
        const l = led.length === 1 ? led[0] : led[k] ?? 0;
        const o = packChannels4(v[seg * 3], v[seg * 3 + 1], v[seg * 3 + 2], l);
        for (let j = 0; j < 4; j++) slots[k * 4 + j] = o[j];
      }
      [tx[leg], ty[leg]] = legTip([v[0] / 255, v[1] / 255, v[2] / 255], [v[3] / 255, v[4] / 255, v[5] / 255]);
    }
    c.outputs.slots = slots; c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const grid: NodeTypeDef = {
  type: "actuator.grid",
  inputs: () => [],
  outputs: () => [bun("x"), bun("y")],
  params: [{ name: "cols", default: 16, min: 1 }, { name: "rows", default: 16, min: 1 }],
  evaluate(c) {
    const g = gridPositions(Math.max(1, Math.floor(c.params.cols as number)), Math.max(1, Math.floor(c.params.rows as number)));
    c.outputs.x = g.x; c.outputs.y = g.y;
  },
};

const ripple: NodeTypeDef = {
  type: "actuator.ripple",
  inputs: () => [bun("x", Float32Array.of(0.5)), bun("y", Float32Array.of(0.5)), bun("cx", Float32Array.of(0.5)), bun("cy", Float32Array.of(0.5)), bun("trig", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  params: [{ name: "speed", default: 0.5, min: 0, unit: "1/s" }, { name: "width", default: 0.12, min: 0.001 }, { name: "decay", default: 0.8, min: 0, unit: "1/s" }],
  timeDependent: true,
  evaluate(c) {
    const trig = asBundle(c.inputs.trig)[0] ?? 0;
    const st = c.state as { t0?: number; prev?: number };
    if (st.t0 === undefined) st.t0 = 0;
    if (trig > 0.5 && (st.prev ?? 0) <= 0.5) st.t0 = c.time;
    st.prev = trig;
    const xs = asBundle(c.inputs.x), ys = asBundle(c.inputs.y);
    const cx = asBundle(c.inputs.cx)[0] ?? 0.5, cy = asBundle(c.inputs.cy)[0] ?? 0.5;
    const n = Math.max(xs.length, ys.length);
    const age = c.time - st.t0;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const d = Math.hypot((xs.length === 1 ? xs[0] : xs[i]) - cx, (ys.length === 1 ? ys[0] : ys[i]) - cy);
      out[i] = rippleValue(d, age, c.params.speed as number, c.params.width as number, c.params.decay as number);
    }
    c.outputs.drive = out;
  },
};

// "Real" view of the simulation: the device energises only the strongest wire of a unit and Main is capped, so a drive that should look like the real unit goes through here first (real 0 = ideal, passes unchanged).
const realizeNode: NodeTypeDef = {
  type: "actuator.realize",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  params: [{ name: "real", default: 0, min: 0, max: 1 }, { name: "mainMax", default: LIMITS.mainMax, min: 0, max: 1 }],
  evaluate(c) { const d = maskDrive(asBundle(c.inputs.drive)); c.outputs.drive = (c.params.real as number) >= 0.5 ? realizeDrive(d, c.params.mainMax as number) : Float32Array.from(d, (v) => Math.max(0, Math.min(1, v))); },
};
const dmxNode: NodeTypeDef = {
  type: "actuator.dmx",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("units"), bun("active")],
  // Packs the drive (e, n, w, s per segment) into 5ch units and universes. Nothing leaves the app unless the Output panel is on and armed is 1; armed 0 writes zeros.
  params: [{ name: "armed", default: 0, min: 0, max: 1 }, { name: "perUni", default: 102, min: 1, max: 102 }, { name: "firstUniverse", default: 1, min: 1, max: 63999 }, { name: "led", default: 0, min: 0, max: 1 }, { name: "mainMax", default: LIMITS.mainMax, min: 0, max: 1 }, { name: "estop", default: 0, min: 0, max: 1 }, { name: "maxOnS", default: LIMITS.maxOnS, min: 1, max: 60 }],
  timeDependent: true,
  evaluate(c) {
    const st = c.state as { guard?: SendGuard; estop?: boolean }, guard = (st.guard ??= new SendGuard()); // one guard per node (not shared)
    const stop = (c.params.estop as number) >= 0.5; if (stop && !st.estop) requestZeroFrames(); st.estop = stop;
    guard.estop = stop; guard.setMaxOn(c.params.maxOnS as number);
    const d = guard.apply(asBundle(c.inputs.drive), c.dt > 0 ? c.dt : 1 / 44), armed = (c.params.armed as number) >= 0.5 && sessionArm.on && sessionGo.on;
    const frames = packFrames(d, { armed, unitsPerUniverse: c.params.perUni as number, firstUniverse: c.params.firstUniverse as number, led: c.params.led as number, mainMax: c.params.mainMax as number });
    publishFrames(st, frames);
    let active = 0; if (armed) for (let i = 0; i + 3 < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2], d[i + 3]) > 0.02) active++;
    c.outputs.units = Float32Array.of(Math.floor(d.length / 4)); c.outputs.active = Float32Array.of(active);
  },
};

export const actuatorPlugin: Plugin = {
  id: "actuator",
  version: "0.1.0",
  name: "Soft actuator", description: "Actuator nodes, drivers and the bench / training panels.", requires: ["std"],
  register(host: PluginHost) { [sma, joint, joint4, platformNode, swarmNode, wave4, motionNode, lfo4Node, pattern4Node, driveSwitchNode, unitMotionNode, trackNode, realizeNode, dmxNode, pack10, policy, leg2, spider8, grid, ripple].forEach((n) => host.registerNodeType({ ...n, category: ({ "actuator.policy": "Actuator/Control", "actuator.grid": "Actuator/Patterns", "actuator.ripple": "Actuator/Patterns", "actuator.lfo4": "Actuator/Patterns", "actuator.pattern4": "Actuator/Patterns" } as Record<string, string>)[n.type] ?? "Actuator/Devices" })); host.registerPanel(trainPanel); host.registerPanel(benchPanel); host.registerPanel(swarmViewPanel); host.registerPanel(swarm3dPanel); host.registerPanel(driveGraphPanel); host.registerPanel(unitDesignPanel); host.registerPanel(unitDesignViewPanel); host.registerPanel(tubeSimPanel); host.registerPanel(tubeViewPanel); host.registerPanel(tube3dPanel); host.registerPanel(posePanel); host.registerPanel(poseViewPanel); host.registerPanel(liveOutputPanel); host.registerPanel(arrayPanel); },
};
