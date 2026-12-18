// 実アプリの配置。共通の部品は packages/app-kit に移した。ここはこのアプリの名前と既定の配置だけを持つ。
// The shared layout parts live in packages/app-kit; this file only holds this app's id and its standard arrangement.
import type { Graph } from "../../packages/core/src";
import type { AppSlots } from "../../packages/ui/src";
import type { ReactNode } from "react";
import { makeLayout as makeKitLayout, type UiCore } from "../../packages/app-kit/src";
import { unitLayout } from "./modes";
export { loadUiCore, ResetLayoutButton, VersionLabel, RESET_EVENT, type UiCore } from "../../packages/app-kit/src";

export const APP_ID = "actuator-lab";
export const standard = unitLayout;
export function makeLayout(graph: Graph, core: UiCore): (slots: AppSlots) => ReactNode { return makeKitLayout(graph, core, { appId: APP_ID, standard }); }
