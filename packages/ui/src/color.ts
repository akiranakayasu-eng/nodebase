// Colour helpers shared by the colour panel (pure, no app names). Colours travel as "#rrggbb" strings; sliders use 0..255; hue is 0..360, s and v 0..1.
export type Rgb = [number, number, number];
export type Hsv = [number, number, number];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** "#rgb" / "#rrggbb" (with or without #) -> [r,g,b] 0..255, or null when it is not a colour. */
export function parseHex(s: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim()); if (!m) return null; let h = m[1]; if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function toHex(rgb: Rgb): string { return "#" + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join(""); }
export function rgbToHsv([r, g, b]: Rgb): Hsv {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d > 0) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx === 0 ? 0 : d / mx, mx];
}
export function hsvToRgb([h, s, v]: Hsv): Rgb {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); v = clamp(v, 0, 1); const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
/** A custom palette: at most `max` distinct colours, newest last; adding a colour already there moves nothing and adds nothing. */
export function addToPalette(p: string[], hex: string, max = 12): string[] { const h = hex.toLowerCase(); if (p.includes(h)) return p; const n = [...p, h]; return n.length > max ? n.slice(n.length - max) : n; }
export const removeFromPalette = (p: string[], hex: string): string[] => p.filter((c) => c !== hex.toLowerCase());
/** Reads a saved palette back: anything that is not a list of colours is dropped (never throws). */
export function parsePalette(raw: unknown, max = 12): string[] { return Array.isArray(raw) ? raw.filter((c): c is string => typeof c === "string" && parseHex(c) !== null).map((c) => toHex(parseHex(c)!)).slice(0, max) : []; }
