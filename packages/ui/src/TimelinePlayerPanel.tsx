import { useEffect, useReducer } from "react";
import { reactPanel } from "./reactPanel";
import { TimelinePanel } from "./TimelinePanel";
import type { Clip, Player } from "../../timeline-core/src";

export interface TimelinePlayerPanelOptions {
  /** The player that runs the show. Its project holds the compositions (the app saves them, e.g. in `app.<appId>`). Something else advances it (see createPlayerClock). */
  player: Player;
  /** Which composition to show (default: the player's current one). */
  comp?(): string;
  /** Called after the panel moved the playhead, started / paused or jumped to a cue, so the app can send events or save. */
  onTransport?(what: "seek" | "play" | "pause" | "cue", compId: string): void;
  clipText?(c: Clip): string;
  onSelectClip?(clipId: string | null): void;
  /** data-testid of the panel's root box (for an app's demo scenario to point at). Default "timeline-player". */
  testId?: string;
  id?: string; title?: string;
}
/**
 * Timeline panel for an app: give it a timeline-core Player and register it (`host.registerPanel(timelinePanel({ player }))`, e.g. in the lower area of a mode).
 * It shows the composition, the playhead and the cues, and handles seek (click on the ruler), play / pause and cue jumps itself; the app only keeps the Player and advances it.
 * Driving it from an app clock (transport) is the intended use: call `player.advance(dt)` with the app's dt, and for a jump from outside use `player.goto(t)` / `play()` / `pause()` (the public commands) — do not write `player.state` by hand. `onTransport` tells the app what the panel itself did, so the app can follow.
 * Size: the root box fills its parent (height 100%, position relative); the host only needs to give the panel area a height.
 */
export function timelinePanel(o: TimelinePlayerPanelOptions) {
  return reactPanel({ id: o.id ?? "timeline", title: o.title ?? "Timeline", icon: "⏱", minSize: { w: 360, h: 200 } }, () => <PlayerView o={o} />);
}
function PlayerView({ o }: { o: TimelinePlayerPanelOptions }) {
  const [, bump] = useReducer((x: number) => x + 1, 0); const p = o.player;
  useEffect(() => { const t = setInterval(bump, 50); return () => clearInterval(t); }, []);
  const id = o.comp?.() ?? p.state.current; const comp = p.comp(id); const st = p.state.comps[id];
  return <div data-testid={o.testId ?? "timeline-player"} style={{ position: "relative", height: "100%", minHeight: 0 }}><TimelinePanel composition={comp} time={st?.time ?? 0} playing={!!st?.playing} selectedClip={undefined} clipText={o.clipText} onSelectClip={o.onSelectClip}
    onSeek={(t) => { p.goto(t, id); o.onTransport?.("seek", id); bump(); }}
    onTogglePlay={() => { if (st?.playing) { p.pause(id); o.onTransport?.("pause", id); } else { p.play(id); o.onTransport?.("play", id); } bump(); }}
    onJumpToCue={(cueId) => { const cues = [...comp.cues].sort((a, b) => a.t - b.t); const i = cues.findIndex((c) => c.id === cueId); if (i >= 0) { p.jumpToCue({ index: i + 1 }, id); o.onTransport?.("cue", id); } bump(); }} /></div>;
}
