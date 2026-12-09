// Bundle the Electron main process to CommonJS with esbuild (shipped with vite).
import { build } from "esbuild";
await build({ entryPoints: ["src/main.ts"], bundle: true, platform: "node", format: "cjs", outfile: "dist/main.cjs", external: ["electron"] });
