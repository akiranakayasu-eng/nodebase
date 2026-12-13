declare module "*?url" { const u: string; export default u; }

/** Short commit of this build, filled in by the shell's vite config (undefined in other builds). */
declare const __BUILD_REV__: string | undefined;
declare module "*?raw" { const t: string; export default t; }
