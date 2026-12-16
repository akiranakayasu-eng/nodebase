import type { Point } from "./viewport";
export interface UiNode { id: string; pos: [number, number]; inputs: string[]; outputs: string[] }
export const NODE_WIDTH = 160;
export const HEADER_H = 28;
export const PORT_GAP = 22;
export const PORT_R = 6;
/** Height of one parameter row drawn inside a node. */
export const PARAM_ROW_H = 24;
export const nodeSize = (n: UiNode) => ({ w: NODE_WIDTH, h: HEADER_H + Math.max(n.inputs.length, n.outputs.length, 1) * PORT_GAP + 8 });
export const inputPos = (n: UiNode, i: number): Point => ({ x: n.pos[0], y: n.pos[1] + HEADER_H + PORT_GAP * (i + 0.5) });
export const outputPos = (n: UiNode, i: number): Point => ({ x: n.pos[0] + NODE_WIDTH, y: n.pos[1] + HEADER_H + PORT_GAP * (i + 0.5) });
