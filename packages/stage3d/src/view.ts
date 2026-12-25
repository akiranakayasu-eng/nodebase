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
  /** how visible the beams are in the air, 0..1 (default 0.3; 0 = no haze pass). Only fixtures with a shadow map take part. */
  setHaze(h: number): void;
  setCamera(c: OrbitView): void;
  resize(width: number, height: number, pixelRatio?: number): void;
  /** vertical field of view in degrees (default 50) */
  setFov(deg: number): void;
  /** draw one frame now */
  render(): void;
  /** what the last render used */
  info(): { ev: number; ambientLux: number; peakLux: number; shadowLights: number; lights: number; haze: number; /** false = this machine cannot make the off-screen target the haze needs */ hazeOk: boolean };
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping;
  RectAreaLightUniformsLib.init();
  const scene3 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.05, 200);
  const hemi = new THREE.HemisphereLight(0x223344, 0x111111, 2); scene3.add(hemi);
  let display: DisplayOptions = { mode: "readable", shadows: true, ...opt.display };
  let scene: Stage3DScene = { room: { width: 6, depth: 8, height: 3.5 }, lights: [] };
  let looks: Record<string, StageLook | undefined> = {};
  let orbit: OrbitView = { yawDeg: 28, pitchDeg: 24, distance: 9, target: [0, 1, 0] };
  let content: THREE.Group | null = null;
  const lights = new Map<string, { l: Stage3DLight; three: THREE.SpotLight | THREE.RectAreaLight; face: THREE.Mesh; lens: THREE.MeshBasicMaterial; map?: THREE.Texture }>();
  let last = { ev: 8, ambientLux: 2, peakLux: 0, shadowLights: 0, lights: 0, haze: 0.3 };
  let haze = 0.3; const hazeLights: THREE.SpotLight[] = []; let hazeMat: THREE.ShaderMaterial | null = null, rt: THREE.WebGLRenderTarget | null = null; const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); let quad: THREE.Mesh | null = null;
  const maxShadow = opt.maxShadowLights ?? 6;

  function clear(): void {
    if (content) { scene3.remove(content); content.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mm = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach((x) => x.dispose()); }); }
    for (const e of lights.values()) { e.map?.dispose(); (e.three as THREE.SpotLight).shadow?.map?.dispose(); }
    lights.clear(); content = null; hazeLights.length = 0; if (quad) { quadScene.remove(quad); quad.geometry.dispose(); quad = null; } hazeMat?.dispose(); hazeMat = null;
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
      const sp = new THREE.SpotLight(0xffffff, 0, 0, wantShadow ? half : THREE.MathUtils.degToRad(field / 2), wantShadow ? 0 : Math.min(0.95, Math.max(0.05, 1 - beam / field)), 2); /* without a beam map the edge is a smoothstep from the field angle in to the beam angle */ sp.position.copy(pos); sp.target.position.copy(tgt);
      if (wantShadow) { map = beamMap(dist, half); sp.map = map; sp.castShadow = true; sp.shadow.mapSize.set(opt.shadowMapSize ?? 1024, opt.shadowMapSize ?? 1024); sp.shadow.bias = -0.0004; sp.shadow.radius = 3; sp.shadow.camera.near = 0.3; }
      g.add(sp, sp.target); three = sp;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.32, 20), mat(0x111111, 0.5, 0.4)); body.position.copy(pos); body.lookAt(tgt); body.rotateX(Math.PI / 2); g.add(body);
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), lensMat); lens.position.copy(pos.clone().add(new THREE.Vector3(...dir).multiplyScalar(0.17))); lens.lookAt(tgt); g.add(lens);
      lights.set(l.id, { l, three, face: lens, lens: lensMat, map });
      if (wantShadow) hazeLights.push(sp);
    }
    last.lights = lights.size; last.shadowLights = shadowUsed; buildHaze();
  }

  /** Haze: single scattering through each shadow-casting fixture's cone, marched in a full-screen pass over the scene's colour and depth. The beam map gives the cone's brightness, the shadow map gives what blocks it, so beams are cut by people and objects. */
  function buildHaze(): void {
    const N = hazeLights.length; if (!N) return;
    const un = (k: string, n: number) => Array.from({ length: n }, (_, i) => k + i);
    const march = hazeLights.map((_, k) => `{ vec4 sc = lMat${k} * vec4(x, 1.0); if (sc.w > 0.0) { vec3 p = sc.xyz / sc.w; if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 && p.z < 1.0) {
        float vis = texture(lSh${k}, vec3(p.xy, p.z - 0.0015)); float I = texture(lMap${k}, p.xy).r; vec3 Ld = x - lPos${k}; float r2 = max(dot(Ld, Ld), 0.05); float c = dot(Ld * inversesqrt(r2), -rd);
        float ph = (1.0 - g * g) / (4.0 * 3.14159 * pow(1.0 + g * g - 2.0 * g * c, 1.5)); acc += lCol${k} * (vis * I / r2 * ph); } } }`).join("\n");
    const uniforms: Record<string, THREE.IUniform> = { tColor: { value: null }, tDepth: { value: null }, invProj: { value: cam.projectionMatrixInverse }, camWorld: { value: cam.matrixWorld }, camPos: { value: cam.position }, sigma: { value: 0.03 } };
    hazeLights.forEach((sp, k) => { uniforms["lMat" + k] = { value: sp.shadow.matrix }; uniforms["lPos" + k] = { value: sp.position }; uniforms["lCol" + k] = { value: new THREE.Vector3() }; uniforms["lSh" + k] = { value: null }; uniforms["lMap" + k] = { value: sp.map }; });
    hazeMat = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform mat4 invProj, camWorld; uniform vec3 camPos; uniform float sigma; varying vec2 vUv;
${un("", N).map((i) => `uniform mat4 lMat${i}; uniform vec3 lPos${i}, lCol${i}; uniform sampler2DShadow lSh${i}; uniform sampler2D lMap${i};`).join("\n")}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec4 base = texture2D(tColor, vUv); float d = texture2D(tDepth, vUv).x;
  vec4 vp = invProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w; vec3 wp = (camWorld * vp).xyz;
  vec3 ro = camPos, rd = normalize(wp - ro); float tMax = min(length(wp - ro), 20.0); const int STEPS = 64; float dt = tMax / float(STEPS), j = hash(gl_FragCoord.xy), g = 0.5; vec3 acc = vec3(0.0);
  for (int i = 0; i < STEPS; i++) { vec3 x = ro + rd * ((float(i) + j) * dt);
${march}
  }
  gl_FragColor = vec4(base.rgb + acc * sigma * dt, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), hazeMat); quad.frustumCulled = false; quadScene.add(quad);
  }
  /** The off-screen target for the haze pass. Checked for completeness (some drivers cannot do multisampled half-float targets with a depth texture): 4x MSAA first, then none; null = no haze on this machine (the picture is drawn without it). */
  let rtBroken = false;
  function ensureTarget(): THREE.WebGLRenderTarget | null {
    if (rtBroken) return null;
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (rt && rt.width === sz.x && rt.height === sz.y) return rt;
    rt?.depthTexture?.dispose(); rt?.dispose(); rt = null; const gl = renderer.getContext();
    for (const samples of [4, 0]) {
      const t = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples }); t.depthTexture = new THREE.DepthTexture(sz.x, sz.y);
      renderer.setRenderTarget(t); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null);
      if (ok) { rt = t; return t; } t.depthTexture.dispose(); t.dispose();
    }
    rtBroken = true; return null;
  }
  function applyLooks(): void {
    const plan = planDisplay(scene, looks, display); last = { ...last, ev: plan.ev, ambientLux: plan.ambientLux, peakLux: plan.peakLux };
    renderer.toneMappingExposure = exposureForEv(plan.ev); hemi.intensity = plan.ambientLux; last.haze = haze;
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
    setScene(s) { scene = s; if (s.haze !== undefined) { haze = Math.min(1, Math.max(0, s.haze)); last.haze = haze; } build(); applyLooks(); },
    setLooks(l) { looks = l; applyLooks(); },
    setDisplay(d) { const rebuild = d.shadows !== undefined && d.shadows !== display.shadows; display = { ...display, ...d }; if (rebuild) build(); applyLooks(); },
    setCamera(c) { orbit = c; applyCamera(); },
    resize(w, h, pr) { if (pr) renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    setFov(d) { cam.fov = d; cam.updateProjectionMatrix(); },
    setHaze(h) { haze = Math.min(1, Math.max(0, h)); last.haze = haze; },
    render() {
      applyLooks(); cam.updateMatrixWorld();
      const t = haze > 0.001 && hazeMat && quad ? ensureTarget() : null;
      if (t && hazeMat) {
        renderer.setRenderTarget(t); renderer.render(scene3, cam); renderer.setRenderTarget(null);
        const u = hazeMat.uniforms; u.tColor.value = t.texture; u.tDepth.value = t.depthTexture; u.sigma.value = haze * 0.1;
        hazeLights.forEach((sp, k) => { const c = sp.color; (u["lCol" + k].value as THREE.Vector3).set(c.r * sp.intensity, c.g * sp.intensity, c.b * sp.intensity); u["lSh" + k].value = sp.shadow.map?.depthTexture ?? null; });
        renderer.render(quadScene, quadCam);
      } else renderer.render(scene3, cam);
    },
    info: () => ({ ...last, hazeOk: !rtBroken }),
    dispose() { clear(); renderer.dispose(); },
  };
}
