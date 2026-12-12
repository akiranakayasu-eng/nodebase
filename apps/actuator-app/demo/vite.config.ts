import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
export default defineConfig({ root: here, plugins: [react()], base: "./", assetsInclude: ["**/*.wasm"], build: { outDir: "dist", emptyOutDir: true, target: "es2022" }, server: { fs: { allow: ["../../.."] } } });
