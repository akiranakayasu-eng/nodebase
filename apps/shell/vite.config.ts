import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
// Which app to embed is data, not code: package.json "nodebaseApp" (override with NODEBASE_APP).
const appPath = resolve(here, process.env.NODEBASE_APP ?? JSON.parse(readFileSync(resolve(here, "package.json"), "utf8")).nodebaseApp);
export default defineConfig({ plugins: [react()], base: "./", resolve: { alias: { "@app": appPath } }, assetsInclude: ["**/*.wasm"], build: { target: "es2022", assetsInlineLimit: 1_000_000,  outDir: "dist/renderer", emptyOutDir: true } });
