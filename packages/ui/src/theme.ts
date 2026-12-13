/** High-contrast Light/Dark themes (CSS variables). Layout and green accent follow the OpenReel Video look (MIT). */
export const themes = {
  light: { "--nb-bg": "#eef0f3", "--nb-panel": "#ffffff", "--nb-fg": "#111418", "--nb-muted": "#4f5868", "--nb-line": "#cfd5de", "--nb-node": "#ffffff", "--nb-node-line": "#7c8697", "--nb-accent": "#0d7f53", "--nb-on-accent": "#ffffff", "--nb-warn": "#c62828", "--nb-on-warn": "#ffffff" },
  dark: { "--nb-bg": "#0d0f11", "--nb-panel": "#1a1d21", "--nb-fg": "#f2f4f8", "--nb-muted": "#9aa3b2", "--nb-line": "#333a44", "--nb-node": "#2b313a", "--nb-node-line": "#8b97aa", "--nb-accent": "#3ddc97", "--nb-on-accent": "#06130d", "--nb-warn": "#ff5a4d", "--nb-on-warn": "#1a0604" },
} as const;
export type ThemeName = keyof typeof themes;
export const portColor: Record<string, string> = { bundle: "#2d8cff", number: "#2d8cff", color: "#ff9f43", bool: "#9b6bff", trigger: "#ff5a4d", string: "#8a93a3", curve: "#18b87a", slots: "#18b87a", vec2: "#2d8cff", vec3: "#2d8cff" };

/** Non-colour design steps. Aliases of ui-core's `--uw-*` (single owner of the look); the literal after the comma is only the fallback when ui-core's stylesheet is not loaded. */
export const tokens = {
  "--nb-space-1": "var(--uw-space-1, 4px)", "--nb-space-2": "var(--uw-space-2, 8px)", "--nb-space-3": "var(--uw-space-3, 12px)", "--nb-space-4": "var(--uw-space-4, 16px)", "--nb-space-5": "var(--uw-space-5, 24px)",
  "--nb-border-w": "var(--uw-border-w, 1px)",
} as const;
