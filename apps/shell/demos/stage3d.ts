// Test-only demo pages for the 3D stage view (criteria STAGE3D1 / STAGE3DH / STAGE3DP). They live outside the shell's renderer on purpose: the shell build (which every app uses) must not need three.
// Built by `npm run build:shell:demos` into dist/demos; the normal app build never reads this folder.
import { createStageView3D, stage3dPanel, createRodFieldView3D } from "../../../packages/stage3d/src";
import { attachViewport3D } from "../../../packages/ui-model/src";
import bundledHdri from "../../../packages/stage3d/assets/hdri/studio_small_03_1k.hdr?url";

const hash = location.hash;
if (hash === "#stage3d-demo") {
  // Demo for the STAGE3D criteria: the physically based 3D stage view (three.js, WebGL2) with fixed scene so pixels can be compared.
  document.body.style.margin = "0"; const host = document.getElementById("root")!; host.innerHTML = '<canvas id="c" data-testid="stage3d" width="640" height="400" style="display:block"></canvas>';
  {
    const v = createStageView3D({ canvas: document.getElementById("c") as HTMLCanvasElement, width: 640, height: 400, preserveDrawingBuffer: true, shadowMapSize: 512 });
    v.setScene({ room: { width: 6, depth: 8, height: 3.5 }, people: [{ x: 0, z: 0.3 }],
      lights: [{ id: "a", position: [-1.2, 3.2, 1.8], direction: [0.35, -1, -0.2], beamDeg: 30, fieldDeg: 60, candela: 30000 }, { id: "b", position: [1.8, 3.2, -2.2], direction: [-0.3, -1, 0.35], beamDeg: 24, candela: 30000 }] });
    v.setCamera({ yawDeg: 28, pitchDeg: 30, distance: 9, target: [0, 0.8, 0] }); v.setLooks({ a: { intensity: 1, color: [1, 0.8, 0.6] }, b: { intensity: 1, color: [0.5, 0.7, 1] } }); v.render();
    (window as unknown as { __stage3d: unknown }).__stage3d = v; (window as unknown as { __ready: boolean }).__ready = true;
  }
} else if (hash === "#rods-demo") {
  // Demo for the RODS criterion: a field of 1,500 bent rods drawn with one InstancedMesh, following the standard viewport (attachViewport3D), plus a frame-time benchmark.
  document.body.style.margin = "0"; const host = document.getElementById("root")!; host.innerHTML = '<div id="box" style="position:relative;width:800px;height:500px;background:var(--nb-panel,#1a1d21)"><canvas id="c" data-testid="rods" width="800" height="500" style="display:block;width:800px;height:500px"></canvas></div>';
  {
    const canvas = document.getElementById("c") as HTMLCanvasElement, v = createRodFieldView3D({ canvas, width: 800, height: 500, preserveDrawingBuffer: true });
    const rods = []; for (let i = 0; i < 50; i++) for (let j = 0; j < 30; j++) rods.push({ base: [(i - 25) * 12, 0, (j - 15) * 12] as [number, number, number], dir: [0, 1, 0] as [number, number, number], bendDeg: 10 + ((i * 7 + j * 3) % 40), bendAzDeg: (i * 31 + j * 17) % 360, segments: 8 });
    v.setRods(rods, { length: 110, diameter: 5 });
    const ctl = attachViewport3D(canvas as never, { home: { yawDeg: 30, pitchDeg: 25, distance: 700, target: [0, 55, 0], ortho: false }, perspectiveOnly: true, easeMs: 0, bounds: () => v.bounds(), onChange: () => { v.setView(ctl.state()); v.render(); } });
    v.setView(ctl.state()); v.render();
    const bench = (n: number) => { const t0 = performance.now(); for (let k = 0; k < n; k++) { ctl.orbit(2, 0); } const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGL2RenderingContext | null; if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); /* forces the queued frames to finish */ return (performance.now() - t0) / n; };
    (window as unknown as { __rods: unknown }).__rods = { v, ctl, bench, hdriUrl: bundledHdri }; (window as unknown as { __ready: boolean }).__ready = true;
  }
} else if (hash === "#stage3d-panel-demo") {
  // Demo for the STAGE3DP criterion: the stage3dPanel (canvas, view buttons, labels, orbit, click-to-select, display switch) in a 640x400 box.
  document.body.style.margin = "0"; const host = document.getElementById("root")!; host.innerHTML = '<div id="box" style="position:relative;width:640px;height:400px"></div><div id="sel" data-testid="sel"></div>';
  {
    let selected: string | null = null; const scene = { room: { width: 6, depth: 8, height: 3.5 }, people: [{ x: 0, z: 0.3 }],
      lights: [{ id: "a", number: 1, name: "Front L", position: [-1.2, 3.2, 1.8], direction: [0.35, -1, -0.2], beamDeg: 30, fieldDeg: 60, candela: 30000 }, { id: "b", number: 2, name: "Back R", position: [1.8, 3.2, -2.2], direction: [-0.3, -1, 0.35], beamDeg: 24, candela: 30000 }] };
    const looks = { a: { intensity: 1, color: [1, 0.8, 0.6] as [number, number, number] }, b: { intensity: 1, color: [0.5, 0.7, 1] as [number, number, number] } };
    stage3dPanel({ scene: () => scene as never, looks: () => looks, selected: () => selected, onSelect: (id) => { selected = id; document.getElementById("sel")!.textContent = `sel=${id}`; } }).mount(document.getElementById("box") as never, {} as never);
    (window as unknown as { __ready: boolean }).__ready = true;
  }
}
