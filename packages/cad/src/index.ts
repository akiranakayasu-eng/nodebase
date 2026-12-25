// @nodebase/cad — simple solid CAD for apps (no three.js: meshes are plain arrays; only stage3d draws). Load it with a dynamic import.
// Recipes (nodebase.cad/1) are evaluated by a bundled Open CASCADE helper program in the desktop app; the browser version is view-only.
// Main-process code (running the helper) is in ./node and is not exported here.
export * from "./recipe";
export * from "./mesh";
export * from "./engine";
export const CAD_VERSION = "0.1.0";
