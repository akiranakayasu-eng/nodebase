// A physically based view of a field of thin, bent rods (thousands, drawn with ONE InstancedMesh draw call) on three.js (WebGL2). App-neutral: the app hands over rods
// (base, direction, bend, segments) and the common length and diameter; the material is an argument. It follows the standard 3D viewport (`attachViewport3D`: the app
// passes the viewport's state to `setView`) and draws on a transparent canvas, so the view background (`--nb-view-bg`) shows through and nothing around it moves.
// Environment light: a built-in studio room (procedural, no file) or any equirectangular HDRI through `setHdri` (e.g. a Poly Haven CC0 file); see docs/rod-field-view.md.
// 曲がる細い棒の大群を 1 回の描画（InstancedMesh）で物理ベース描画する部品。アプリ名なし。材質は引数。標準の 3D ビューポートに従い、背景は透明（--nb-view-bg が見える）。
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { viewCamera, type ViewState } from "@nodebase/ui-model";
import { rodBounds, rodInstanceCount, rodMatrices, type RodItem, type RodSize } from "./rodplan";

/** What a rod looks like. The defaults are PLACEHOLDERS (an orange, no source for the numbers); the app should pass its own measured values. */
export interface RodMaterial { color: number; roughness: number; metalness: number; opacity: number }
export const DEFAULT_ROD_MATERIAL: RodMaterial = { color: 0xe8741c, roughness: 0.45, metalness: 0, opacity: 1 };
export interface RodFieldOptions {
  canvas: HTMLCanvasElement; width?: number; height?: number; pixelRatio?: number;
  /** the most cylinders the view can hold (default 40,000); more are dropped */
  capacity?: number; material?: Partial<RodMaterial>; fovDeg?: number; preserveDrawingBuffer?: boolean;
  /** how bright the environment is (default 1) */
  envIntensity?: number;
}
export interface RodFieldView {
  setRods(rods: readonly RodItem[], size: RodSize): void;
  setMaterial(m: Partial<RodMaterial>): void;
  /** the built-in studio room light (default) */
  useStudioEnvironment(): void;
  /** an equirectangular .hdr from a URL, or an already made texture; resolves when it is in use. The built-in room stays if loading fails. */
  setHdri(source: string | THREE.Texture): Promise<void>;
  /** follow the standard viewport: pass its `state()` (and `fovDeg`) after every change */
  setView(s: ViewState): void;
  resize(width: number, height: number, pixelRatio?: number): void;
  render(): void;
  /** the bounds for the viewport's `bounds()` (Fit): a sphere plus the points the rods fill */
  bounds(): ReturnType<typeof rodBounds>;
  info(): { rods: number; cylinders: number; capacity: number; drawCalls: number; triangles: number; envKind: "studio" | "hdri" };
  dispose(): void;
}

export function createRodFieldView3D(opt: RodFieldOptions): RodFieldView {
  const W = opt.width ?? (opt.canvas.clientWidth || 800), H = opt.height ?? (opt.canvas.clientHeight || 500), fov = opt.fovDeg ?? 35, capacity = opt.capacity ?? 40000;
  const renderer = new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: true, alpha: true, preserveDrawingBuffer: opt.preserveDrawingBuffer ?? false });
  renderer.setPixelRatio(opt.pixelRatio ?? 1); renderer.setSize(W, H, false); renderer.setClearColor(0x000000, 0); renderer.toneMapping = THREE.AgXToneMapping;
  const scene = new THREE.Scene(), persp = new THREE.PerspectiveCamera(fov, W / H, 1, 1000), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  let m: RodMaterial = { ...DEFAULT_ROD_MATERIAL, ...opt.material };
  const material = new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness, transparent: m.opacity < 1, opacity: m.opacity, envMapIntensity: opt.envIntensity ?? 1 });
  const geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false);
  const mesh = new THREE.InstancedMesh(geom, material, capacity); mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
  const pmrem = new THREE.PMREMGenerator(renderer); let envTex: THREE.Texture | null = null, envKind: "studio" | "hdri" = "studio";
  const room = new RoomEnvironment(); const studio = pmrem.fromScene(room, 0.04).texture; room.dispose();
  const setEnv = (t: THREE.Texture, kind: "studio" | "hdri") => { if (envTex && envTex !== studio) envTex.dispose(); envTex = t; scene.environment = t; envKind = kind; };
  setEnv(studio, "studio");
  let view: ViewState = { yawDeg: 30, pitchDeg: 20, distance: 100, target: [0, 0, 0], ortho: false }, rods: readonly RodItem[] = [], size: RodSize = { length: 1, diameter: 1 }, mats = new Float32Array(0), width = W, height = H, disposed = false;
  const applyView = () => {
    const c = viewCamera(view, fov), cam = view.ortho ? ortho : persp, d = view.distance;
    cam.position.set(...c.position); cam.up.set(...c.up); cam.lookAt(...view.target);
    if (view.ortho) { const a = width / Math.max(1, height); ortho.left = -c.halfHeight * a; ortho.right = c.halfHeight * a; ortho.top = c.halfHeight; ortho.bottom = -c.halfHeight; ortho.near = d * 0.01; ortho.far = d * 20; ortho.updateProjectionMatrix(); }
    else { persp.aspect = width / Math.max(1, height); persp.fov = fov; persp.near = Math.max(d * 0.01, 1e-3); persp.far = d * 20; persp.updateProjectionMatrix(); }
  };
  applyView();
  const self: RodFieldView = {
    setRods(r, s) {
      rods = r; size = s; const total = Math.min(rodInstanceCount(r), capacity);
      // fill the instance matrices straight from the plan (one flat array), keeping at most `capacity` cylinders
      if (mats.length < total * 16) mats = new Float32Array(total * 16); rodMatrices(r, s, mats);
      (mesh.instanceMatrix.array as Float32Array).set(mats.subarray(0, total * 16)); mesh.count = total; mesh.instanceMatrix.needsUpdate = true;
    },
    setMaterial(p) { m = { ...m, ...p }; material.color.setHex(m.color); material.roughness = m.roughness; material.metalness = m.metalness; material.opacity = m.opacity; material.transparent = m.opacity < 1; material.needsUpdate = true; },
    useStudioEnvironment() { setEnv(studio, "studio"); },
    async setHdri(src) {
      let tex: THREE.Texture;
      if (typeof src === "string") { const hdr = await new HDRLoader().loadAsync(src); hdr.mapping = THREE.EquirectangularReflectionMapping; tex = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); }
      else { src.mapping = THREE.EquirectangularReflectionMapping; tex = pmrem.fromEquirectangular(src).texture; }
      if (!disposed) setEnv(tex, "hdri"); else tex.dispose();
    },
    setView(s) { view = s; applyView(); },
    resize(w, h, pr) { width = w; height = h; if (pr) renderer.setPixelRatio(pr); renderer.setSize(w, h, false); applyView(); },
    render() { renderer.render(scene, view.ortho ? ortho : persp); },
    bounds: () => rodBounds(rods, size),
    info: () => ({ rods: rods.length, cylinders: mesh.count, capacity, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, envKind }),
    dispose() { disposed = true; mesh.dispose(); geom.dispose(); material.dispose(); if (envTex && envTex !== studio) envTex.dispose(); studio.dispose(); pmrem.dispose(); renderer.dispose(); },
  };
  return self;
}
