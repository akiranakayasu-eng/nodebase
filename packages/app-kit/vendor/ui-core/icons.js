// A small self-drawn icon set: 15 x 15 px, 1px line, round ends and corners, currentColor (rule V01, Akira 2026-12-15).
// Drawn here from scratch; no third-party icon files or code are copied. DOM only; no app knowledge.
// 日本語: 自作のアイコンセット。15px・線 1px・丸端・丸角・currentColor。外部のアイコンは複製しない。
// createIcon(name, { doc?, size? }) -> <svg class="uw-icon" width=15 height=15 viewBox="0 0 15 15">; ICON_NAMES lists them.
export const ICON_SIZE = 15;
const ICONS = {
  fold: { d: ['M4 6l3.5 3.5L11 6'] },
  unfold: { d: ['M6 4l3.5 3.5L6 11'] },
  close: { d: ['M4 4l7 7M11 4l-7 7'] },
  plus: { d: ['M7.5 3v9M3 7.5h9'] },
  minus: { d: ['M3 7.5h9'] },
  check: { d: ['M3.5 8l3 3 5-6'] },
  more: { dots: [[3.5, 7.5], [7.5, 7.5], [11.5, 7.5]] },
  maximize: { d: ['M9 3h3v3M6 12H3V9M12 3L8.5 6.5M3 12l3.5-3.5'] },
  restore: { d: ['M3.5 8.5h3v3M11.5 6.5h-3v-3M6.5 8.5L3 12M8.5 6.5L12 3'] },
  'split-h': { d: ['M2.5 3.5h10v8h-10zM7.5 3.5v8'] },
  'split-v': { d: ['M2.5 3.5h10v8h-10zM2.5 7.5h10'] },
  join: { d: ['M2.5 3.5h10v8h-10zM5 7.5h5'] },
  swap: { d: ['M3 5.5h8.5M9.5 3.5l2 2-2 2M12 9.5H3.5M5.5 7.5l-2 2 2 2'] },
  move: { d: ['M2.5 7.5h9M9.5 5l2.5 2.5L9.5 10M2.5 3.5v8'] },
  undo: { d: ['M5 4L3 6l2 2M3 6h5.5a3 3 0 010 6H6'] },
  redo: { d: ['M10 4l2 2-2 2M12 6H6.5a3 3 0 000 6H9'] },
  trash: { d: ['M3.5 4.5h8M6 4.5V3h3v1.5M4.5 4.5l.5 7.5h5l.5-7.5M6.5 7v3M8.5 7v3'] },
  eye: { d: ['M1.5 7.5S4 3.5 7.5 3.5s6 4 6 4-2.5 4-6 4-6-4-6-4z'], circles: [[7.5, 7.5, 1.5]] },
  sliders: { d: ['M3 5h9M3 10h9'], circles: [[5, 5, 1.5], [10, 10, 1.5]] },
};
export const ICON_NAMES = Object.keys(ICONS);

export function createIcon(name, { doc = globalThis.document, size = ICON_SIZE } = {}) {
  const spec = ICONS[name];
  if (!spec) throw new Error(`unknown icon: ${name}`);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'uw-icon'); svg.setAttribute('width', String(size)); svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${ICON_SIZE} ${ICON_SIZE}`); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true'); svg.dataset.icon = name;
  for (const d of spec.d || []) { const p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  for (const [cx, cy, r] of spec.circles || []) { const c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); svg.append(c); }
  for (const [cx, cy] of spec.dots || []) { const c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', '0.9'); c.setAttribute('fill', 'currentColor'); c.setAttribute('stroke', 'none'); svg.append(c); }
  return svg;
}
