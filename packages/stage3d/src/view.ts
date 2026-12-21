// Physically based 3D stage view on three.js (WebGL2). The app hands over a scene (room, fixtures with photometry, people) and, per frame, each fixture's look.
// Stage 1: floor pools of light (spot map from the beam distribution), shadows, AgX tone mapping, camera EV, "physical" / "readable" display.
// No app names here; lights are described by position, aim, candela, beam/field angle. / アプリ名なし。
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { lightDirection, type StageLook } from "@nodebase/lighting";
import { exposureForEv, lightDistribution, planDisplay, DEFAULT_CANDELA, type DisplayOptions, type Stage3DLight, type Stage3DScene } from "./plan";

export interface OrbitView { yawDeg: number; pitchDeg: number; distance: number; target: [number, number, number] }
export interface StageView3DOptions {
  canvas: HTMLCanvasElement; width?: number; height?: number; pixelRatio?: number;
  display?: DisplayOptions;
  /** how many fixtures cast shadows and use their beam map (each costs 2 texture units); default 6 */
  maxShadowLights?: number; shadowMapSize?: number;
  /** keep the last frame readable (tests, screenshots) */
  preserveDrawingBuffer?: boolean;
}
export interface StageView3D {
  setScene(scene: Stage3DScene): void;
  setLooks(looks: Record<string, StageLook | undefined>): void;
  setDisplay(d: Partial<DisplayOptions>): void;
  setCamera(c: OrbitView): void;
  resize(width: number, height: number, pixelRatio?: number): void;
  /** vertical field of view in degrees (default 50) */
  setFov(deg: number): void;
  /** draw one frame now */
  render(): void;
  /** what the last render used */
  info(): { ev: number; ambientLux: number; peakLux: number; shadowLights: number; lights: number };
  dispose(): void;
}

const mat = (c: number, r = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: metal });
const srgb = (c: [number, number, number]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

/** Beam map for a spot: brightness (0..1, linear) over the cone's image plane; r = tan(θ)/tan(half). */
function beamMap(dist: { at(t: number): number }, halfRad: number): THREE.DataTexture {
  const N = 128, data = new Uint8Array(N * N * 4), th = Math.tan(halfRad);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = ((x + 0.5) / N) * 2 - 1, v = ((y + 0.5) / N) * 2 - 1, r = Math.hypot(u, v);
    const deg = (Math.atan(r * th) * 180) / Math.PI, val = r > 1 ? 0 : dist.at(deg), e = Math.round(255 * Math.pow(Math.min(1, val), 1 / 2.2)), k = (y * N + x) * 4;
    data[k] = data[k + 1] = data[k + 2] = e; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

export function createStageView3D(opt: StageView3DOptions): StageView3D {
  const W = opt.width ?? opt.canvas.clientWidth ?? 800, H = opt.height ?? opt.canvas.clientHeight ?? 500;
  const renderer = new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: true, preserveDrawingBuffer: opt.preserveDrawingBuffer ?? false });
  renderer.setPixelRatio(opt.pixelRatio ?? 1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.AgXToneMapping;
  RectAreaLightUniformsLib.init();
  const scene3 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.05, 200);
  const hemi = new THREE.HemisphereLight(0x223344, 0x111111, 2); scene3.add(hemi);
  let display: DisplayOptions = { mode: "readable", shadows: true, ...opt.display };
  let scene: Stage3DScene = { room: { width: 6, depth: 8, height: 3.5 }, lights: [] };
  let looks: Record<string, StageLook | undefined> = {};
  let orbit: OrbitView = { yawDeg: 28, pitchDeg: 24, distance: 9, target: [0, 1, 0] };
  let content: THREE.Group | null = null;
  const lights = new Map<string, { l: Stage3DLight; three: THREE.SpotLight | THREE.RectAreaLight; face: THREE.Mesh; lens: THREE.MeshBasicMaterial; map?: THREE.Texture }>();
  let last = { ev: 8, ambientLux: 2, peakLux: 0, shadowLights: 0, lights: 0 };
  const maxShadow = opt.maxShadowLights ?? 6;

  function clear(): void {
    if (content) { scene3.remove(content); content.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mm = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach((x) => x.dispose()); }); }
    for (const e of lights.values()) { e.map?.dispose(); (e.three as THREE.SpotLight).shadow?.map?.dispose(); }
    lights.clear(); content = null;
  }
  function build(): void {
    clear(); const g = new THREE.Group(); content = g; scene3.add(g);
    const { width: rw, depth: rd, height: rh } = scene.room, walls = scene.room.walls ?? ["back", "left", "right"];
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), mat(0x5a5a5a, 0.7)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const wall = (name: string, w: number, x: number, z: number, ry: number, c: number) => { if (!walls.includes(name as "back")) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, rh), mat(c)); m.position.set(x, rh / 2, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m); };
    wall("back", rw, 0, -rd / 2, 0, 0xb8b8b8); wall("front", rw, 0, rd / 2, Math.PI, 0x5a5a5a); wall("left", rd, -rw / 2, 0, Math.PI / 2, 0x3a3a3a); wall("right", rd, rw / 2, 0, -Math.PI / 2, 0x3a3a3a);
    for (const p of scene.people ?? []) {
      const sit = p.pose === "sit", ht = p.height ?? (sit ? 1.2 : 1.7), cloth = mat(0x2a3a5a, 0.9), skin = mat(0xc89a7a, 0.55);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, Math.max(0.1, ht - 0.75), 8, 16), cloth); body.position.set(p.x, (ht - 0.22) / 2 + 0.1, p.z); body.castShadow = body.receiveShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 12), skin); head.position.set(p.x, ht - 0.1, p.z); head.castShadow = head.receiveShadow = true; g.add(body, head);
    }
    let shadowUsed = 0;
    for (const l of scene.lights) {
      const dir = lightDirection(l), pos = new THREE.Vector3(...l.position), tgt = pos.clone().add(new THREE.Vector3(...dir)), dist = lightDistribution(l);
      const beam = Math.min(170, l.beamDeg ?? l.beam ?? 30), field = l.fieldDeg ?? beam * 1.6;
      let three: THREE.SpotLight | THREE.RectAreaLight, map: THREE.Texture | undefined;
      if (l.shape === "panel") {
        const [w, h] = l.sizeM ?? [0.95, 0.24]; three = new THREE.RectAreaLight(0xffffff, 0, w, h); three.position.copy(pos); three.lookAt(tgt); g.add(three);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })); face.position.copy(pos); face.quaternion.copy(three.quaternion); g.add(face);
        lights.set(l.id, { l, three, face, lens: face.material as THREE.MeshBasicMaterial }); continue;
      }
      const wantShadow = display.shadows !== false && l.shadow !== false && shadowUsed < maxShadow; if (wantShadow) shadowUsed++;
      const half = Math.min(Math.PI / 2 - 0.05, THREE.MathUtils.degToRad(Math.max(field, beam) / 2 * 1.15));
      const sp = new THREE.SpotLight(0xffffff, 0, 0, half, wantShadow ? 0 : 0.6, 2); sp.position.copy(pos); sp.target.position.copy(tgt);
      if (wantShadow) { map = beamMap(dist, half); sp.map = map; sp.castShadow = true; sp.shadow.mapSize.set(opt.shadowMapSize ?? 1024, opt.shadowMapSize ?? 1024); sp.shadow.bias = -0.0004; sp.shadow.radius = 3; sp.shadow.camera.near = 0.3; }
      g.add(sp, sp.target); three = sp;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.32, 20), mat(0x111111, 0.5, 0.4)); body.position.copy(pos); body.lookAt(tgt); body.rotateX(Math.PI / 2); g.add(body);
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), lensMat); lens.position.copy(pos.clone().add(new THREE.Vector3(...dir).multiplyScalar(0.17))); lens.lookAt(tgt); g.add(lens);
      lights.set(l.id, { l, three, face: lens, lens: lensMat, map });
    }
    last.lights = lights.size; last.shadowLights = shadowUsed;
  }
  function applyLooks(): void {
    const plan = planDisplay(scene, looks, display); last = { ...last, ev: plan.ev, ambientLux: plan.ambientLux, peakLux: plan.peakLux };
    renderer.toneMappingExposure = exposureForEv(plan.ev); hemi.intensity = plan.ambientLux;
    for (const { l, three, lens } of lights.values()) {
      const lk = looks[l.id], a = Math.min(1, Math.max(0, lk?.intensity ?? 0)), c = srgb(lk?.color ?? [1, 1, 1]), cd = (l.candela ?? DEFAULT_CANDELA) * a;
      three.color.copy(c);
      if ((three as THREE.RectAreaLight).isRectAreaLight) { const ra = three as THREE.RectAreaLight; ra.intensity = cd / Math.max(1e-3, ra.width * ra.height); }
      else three.intensity = cd;
      lens.color.copy(c).multiplyScalar(a > 0.01 ? (3 * a) / exposureForEv(plan.ev) : 0.02 / exposureForEv(plan.ev)); // the lens reads bright on screen at any exposure
    }
  }
  function applyCamera(): void {
    const y = (orbit.yawDeg * Math.PI) / 180, p = (orbit.pitchDeg * Math.PI) / 180, [tx, ty, tz] = orbit.target;
    cam.position.set(tx + orbit.distance * Math.cos(p) * Math.sin(y), ty + orbit.distance * Math.sin(p), tz + orbit.distance * Math.cos(p) * Math.cos(y)); cam.lookAt(tx, ty, tz);
  }
  build(); applyCamera();
  return {
    setScene(s) { scene = s; build(); applyLooks(); },
    setLooks(l) { looks = l; applyLooks(); },
    setDisplay(d) { const rebuild = d.shadows !== undefined && d.shadows !== display.shadows; display = { ...display, ...d }; if (rebuild) build(); applyLooks(); },
    setCamera(c) { orbit = c; applyCamera(); },
    resize(w, h, pr) { if (pr) renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    setFov(d) { cam.fov = d; cam.updateProjectionMatrix(); },
    render() { applyLooks(); renderer.render(scene3, cam); },
    info: () => ({ ...last }),
    dispose() { clear(); renderer.dispose(); },
  };
}
