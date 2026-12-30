// Show の時間軸: 基盤の timeline-core の Player（場面切替の値トラック "scene" を持つ）と、タイムラインのパネル、値のノード。保存は app.<appId>（今は既定のコンポジションのみ）。
// The Show timeline: a timeline-core Player holding the value track "scene" (scene switching), the timeline panel and the value node, all from the base. Saved under app.<appId> later.
import type { Plugin } from "../../packages/core/src";
import { Player, createPlayerClock, timelineValuePlugin, type Project } from "../../packages/timeline-core/src";
import { timelinePanel } from "../../packages/ui/src";
import { sessionGo } from "../../packages/actuator/src";

export const SHOW_COMP = "show";
export const showProject: Project = {
  schemaVersion: 1, queue: { enabled: true, loop: true },
  compositions: [{
    id: SHOW_COMP, name: "Show", duration: 40, fps: 30, cues: [],
    // scene 0 = slow wide wave, scene 1 = fast narrow wave from another direction; 2 s cross-fades.
    tracks: [{ id: "scene", kind: "value", name: "Scene", enabled: true, target: "scene", keys: [{ t: 0, v: 0 }, { t: 18, v: 0 }, { t: 20, v: 1 }, { t: 38, v: 1 }, { t: 40, v: 0 }] },
      // pattern: which voltage pattern slot (0 = slot 1 … 3 = slot 4) drives the single unit; a key between two slots cross-fades. Starts on slot 1 (the unit motion); add keys with an ease to switch.
      { id: "pattern", kind: "value", name: "Pattern", enabled: true, target: "pattern", keys: [{ t: 0, v: 0 }] }],
  }],
};
export const showPlayer = new Player(showProject);

/** Starts the show clock (browser only). The player plays from the start and loops. */
let started = false;
export function startShowClock(): void {
  if (started || typeof window === "undefined") return; started = true;
  createPlayerClock(showPlayer).start(); // the clock runs, but nothing plays by itself: Live starts the show with Go, Show with the timeline's play button
}

/** Go in Live: play the show from its head (on), or stop it back to the head (off). */
sessionGo.onGo = (on) => { if (on) { showPlayer.stop(SHOW_COMP); showPlayer.play(SHOW_COMP); } else showPlayer.stop(SHOW_COMP); };
export const SHOW_TIMELINE_PANEL = "show.timeline";
/** Live: the same show, but nothing can be edited and play / rewind / seek are locked; only Go works (the output switches ARM and Go are in the Output panel). */
export const LIVE_TIMELINE_PANEL = "live.timeline";
const showTimelinePanelPlugin: Plugin = { id: "app.show-timeline", version: "1.0.0", name: "Show timeline", description: "Timeline panel of the Show mode.", register(host) { host.registerPanel(timelinePanel({ player: showPlayer, id: SHOW_TIMELINE_PANEL, title: "Timeline" })); host.registerPanel(timelinePanel({ player: showPlayer, id: LIVE_TIMELINE_PANEL, title: "Timeline", live: true, testId: "live-timeline" })); } };
export const showTimelinePlugins: Plugin[] = [timelineValuePlugin(() => showPlayer), showTimelinePanelPlugin];
