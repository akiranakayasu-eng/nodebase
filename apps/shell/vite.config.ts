import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
// Which app to embed is data, not code: package.json "nodebaseApp" (override with NODEBASE_APP).
const appPath = resolve(here, process.env.NODEBASE_APP ?? JSON.parse(readFileSync(resolve(here, "package.json"), "utf8")).nodebaseApp);
// The running build identifies itself: the short commit (and "+" if the working tree has uncommitted changes). Falls back to "dev" when git is not available.
const git = (c: string) => { try { return execSync(c, { cwd: here, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } };
const buildRev = (git("git rev-parse --short=7 HEAD") || "dev") + (git("git status --porcelain --untracked-files=no") ? "+" : "");
export default defineConfig({ define: { __BUILD_REV__: JSON.stringify(buildRev) }, plugins: [react()], base: "./", resolve: { alias: { "@app": appPath } }, assetsInclude: ["**/*.wasm"], build: { target: "es2022", assetsInlineLimit: 1_000_000,  outDir: "dist/renderer", emptyOutDir: true } });
