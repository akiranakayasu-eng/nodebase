// Shared pieces every nodebase app needs to put the base panels into a ui-core arrangement with one Undo. App-neutral: the app id and its standard arrangement are arguments.
export * from "./undo";
export * from "./bridge";
export { makeLayout, standardFourPanel, loadUiCore, VersionLabel, ResetLayoutButton, RESET_EVENT, type UiCore, type LayoutOptions } from "./layout";
