// Bundle the Electron main process and preload to CommonJS with esbuild (shipped with vite).
import { build } from "esbuild";
await build({ entryPoints: ["src/main.ts"], bundle: true, platform: "node", format: "cjs", outfile: "dist/main.cjs", external: ["electron"] });
await build({ entryPoints: ["src/preload.ts"], bundle: true, platform: "node", format: "cjs", outfile: "dist/preload.cjs", external: ["electron"] });
