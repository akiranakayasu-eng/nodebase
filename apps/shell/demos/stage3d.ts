// Test-only demo pages for the 3D stage view (criteria STAGE3D1 / STAGE3DH / STAGE3DP). They live outside the shell's renderer on purpose: the shell build (which every app uses) must not need three.
// Built by `npm run build:shell:demos` into dist/demos; the normal app build never reads this folder.
import { createStageView3D, stage3dPanel } from "../../../packages/stage3d/src";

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
