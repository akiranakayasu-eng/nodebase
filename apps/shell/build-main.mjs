// Bundle the Electron main process and preload to CommonJS with esbuild (shipped with vite).
import { build } from "esbuild";
await build({ entryPoints: ["src/main.ts"], bundle: true, platform: "node", format: "cjs", outfile: "dist/main.cjs", external: ["electron"] });
// アプリ側の main 処理（任意）: NODEBASE_APP_MAIN で指す TS を dist/app-main.cjs にまとめる。
if (process.env.NODEBASE_APP_MAIN) await build({ entryPoints: [process.env.NODEBASE_APP_MAIN], bundle: true, platform: "node", format: "cjs", outfile: "dist/app-main.cjs", external: ["electron"] });
await build({ entryPoints: ["src/preload.ts"], bundle: true, platform: "node", format: "cjs", outfile: "dist/preload.cjs", external: ["electron"] });
