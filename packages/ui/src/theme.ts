/** High-contrast Light/Dark themes (CSS variables). */
export const themes = {
  dark: { "--nb-bg": "#14161a", "--nb-panel": "#1f2228", "--nb-fg": "#f2f4f8", "--nb-muted": "#9aa3b2", "--nb-line": "#3a404b", "--nb-accent": "#4da3ff", "--nb-warn": "#ff5a4d" },
  light: { "--nb-bg": "#ffffff", "--nb-panel": "#f1f3f6", "--nb-fg": "#0b0d10", "--nb-muted": "#4a5260", "--nb-line": "#b9c0cc", "--nb-accent": "#0b63d1", "--nb-warn": "#c62828" },
} as const;
export type ThemeName = keyof typeof themes;
export const portColor: Record<string, string> = { bundle: "#4da3ff", number: "#4da3ff", color: "#ff9f43", bool: "#b78bff", trigger: "#ff5a4d", string: "#9aa3b2", curve: "#3ddc97", slots: "#3ddc97", vec2: "#4da3ff", vec3: "#4da3ff" };
