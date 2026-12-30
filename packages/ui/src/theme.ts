/** High-contrast Light/Dark themes (CSS variables). Layout and green accent follow the OpenReel Video look (MIT). */
export const themes = {
  // The look belongs to ui-core's `--uw-*` (the single owner); this app-side palette overrides them. Values that only the node editor uses (node, node-line, warn) stay `--nb-*`.
  light: { "--nb-view-bg": "#e3e7ed", "--uw-toolbar": "#eef0f3", "--uw-surface": "#ffffff", "--uw-text": "#111418", "--uw-text-dim": "#4f5868", "--uw-border": "#cfd5de", "--uw-accent": "#0d7f53", "--uw-active-text": "#ffffff", "--nb-node": "#ffffff", "--nb-node-line": "#7c8697", "--nb-warn": "#c62828", "--nb-on-warn": "#ffffff" },
  dark: { "--nb-view-bg": "#08090b", "--uw-toolbar": "#0d0f11", "--uw-surface": "#1a1d21", "--uw-text": "#f2f4f8", "--uw-text-dim": "#9aa3b2", "--uw-border": "#333a44", "--uw-accent": "#3ddc97", "--uw-active-text": "#06130d", "--nb-node": "#2b313a", "--nb-node-line": "#8b97aa", "--nb-warn": "#ff5a4d", "--nb-on-warn": "#1a0604" },
} as const;
/** nodebase's colour names are aliases of ui-core's, so one override of `--uw-*` restyles both. */
export const colourAliases = {
  "--nb-bg": "var(--uw-toolbar)", "--nb-panel": "var(--uw-surface)", "--nb-fg": "var(--uw-text)", "--nb-muted": "var(--uw-text-dim)", "--nb-line": "var(--uw-border)",
  "--nb-accent": "var(--uw-accent)", "--nb-on-accent": "var(--uw-active-text)",
} as const;
export type ThemeName = keyof typeof themes;
/** Default colours of the node families (top band), used in order when an app does not give one. Chosen to read on both themes (white text on the band). */
export const familyPalette = ["#26815a", "#3574b0", "#986814", "#845bc8", "#c04c3c", "#5c6b80", "#bc4589", "#2e7b86"] as const;
/** The band of a group node (also reads with white text). */
export const groupBand = "#1d6f4e";
export const portColor: Record<string, string> = { bundle: "#2d8cff", number: "#2d8cff", color: "#ff9f43", bool: "#9b6bff", trigger: "#ff5a4d", string: "#8a93a3", curve: "#18b87a", slots: "#18b87a", vec2: "#2d8cff", vec3: "#2d8cff" };

/** Non-colour design steps. Aliases of ui-core's `--uw-*` (single owner of the look); the literal after the comma is only the fallback when ui-core's stylesheet is not loaded. */
export const tokens = {
  /** Text on a node family's coloured band (the band colours are chosen to take white text on both themes). */
  "--nb-on-band": "#ffffff",
  "--nb-ctl-h": "var(--nb-ctl-h-pref, var(--uw-hit, 24px))", "--nb-label-min": "11ch", "--nb-field-min": "4ch", "--nb-field-max": "10ch", "--nb-space-1": "var(--uw-space-1, 4px)", "--nb-space-2": "var(--uw-space-2, 8px)", "--nb-space-3": "var(--uw-space-3, 12px)", "--nb-space-4": "var(--uw-space-4, 16px)", "--nb-space-5": "var(--uw-space-5, 24px)",
  "--nb-border-w": "var(--uw-border-w, 1px)",
  "--nb-font-body": "var(--uw-font-body, 12.5px)", "--nb-font-small": "var(--uw-font-small, 10.5px)", "--nb-font-section": "var(--uw-font-section, 11px)", "--nb-icon": "var(--uw-icon, 15px)", "--nb-font-1": "var(--uw-font-small, 10.5px)", "--nb-font-2": "var(--uw-font-body, 12.5px)", "--nb-font-3": "var(--uw-font-body, 12.5px)", "--nb-font-4": "var(--uw-font-4, 15px)", "--nb-font-5": "var(--uw-font-5, 18px)",
  "--nb-radius-sm": "var(--uw-radius-sm, 4px)", "--nb-radius": "var(--uw-radius, 6px)", "--nb-radius-lg": "var(--uw-radius-lg, 10px)",
  "--nb-shadow": "var(--uw-shadow-deep, 0 12px 32px rgb(0 0 0 / .38))",
} as const;

/** Series colours for the timeline rows (fixed hues so a row keeps its colour across themes). */
export const seriesPalette = ["#4aa3ff", "#e0a030", "#c77dff", "#ff7a7a", "#4dd0c8", "#9bd24a"] as const;
/** Timeline channel colours (ch1…ch8, repeated for 9–16); each one can be changed from the legend. */
export const channelPalette = ["#3ddc97", "#4aa3ff", "#e0a030", "#c77dff", "#ff7a7a", "#4dd0c8", "#9bd24a", "#ff9f43"] as const;
/** Layout measurements that are not look values: breakpoints and the room kept free around a fitted view. */
/** Smallest size (px) a panel may be dragged to. One rule for every panel: wide enough that its labels and fields read in full. Apps pass these to the layout registry as `minSize`. */
export const panelMin = { library: { w: 200, h: 120 }, canvas: { w: 320, h: 200 }, inspector: { w: 300, h: 120 }, scope: { w: 380, h: 150 }, header: { w: 240, h: 44 } } as const;
/** Fixed row heights (px) of the timeline panel: they never depend on the data or the selection (rule STAB1). */
export const timelineLayout = { row: 28, ruler: 24, cueRow: 30, labelW: 132, trackH: 52, overview: 24 } as const;
export const layoutPx = { narrow: 1200, fitV: 28, fitSide: 24, rowFold: 28, rowOpen: 220, colName: 70, colValue: 64, portHit: 22, connectRadius: 36, ghostW: 160, ghostH: 64 } as const;
/** The colour behind the person in the camera's picture until the person picks one (cameraBackdrop.ts). It is painted into a picture, so it is a value and not a CSS token. */
export const backdropColour = "#1f8f4e";
