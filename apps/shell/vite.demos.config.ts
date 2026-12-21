import { defineConfig } from "vite";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
// Test-only demo pages (the 3D stage view needs three). Separate from the app build so apps that do not use three still build.
export default defineConfig({ root: resolve(here, "demos"), base: "./", build: { target: "es2022", outDir: resolve(here, "dist/demos"), emptyOutDir: true } });
