# Graph editor: prior art and what we took / グラフエディター: 既存ツールの検討と取り入れた点
(2026-12-22. Written from the tools' public documentation and common knowledge; none was run hands-on in this session. 公開資料と一般的な知識から書いた。今回は実機で動かしていない。)

| Tool | What it does | Taken / 取り入れ |
|---|---|---|
| Blender Graph Editor | F-curves per property, Bezier handles per key, interpolation mode per key (constant/linear/Bezier/ease…), per-channel list | Per-key interpolation chosen from a menu; Bezier handles on the selected key; curves of all tracks overlaid, the selected one thicker |
| After Effects Graph Editor | Value graph / speed graph, easy ease presets (F9), influence handles, toggle channels | "Ease in-out" preset = easy ease; presets plus custom handles; show all / selected tracks. Speed graph NOT built (later) |
| Vezér | Timeline sequencer with per-segment easing presets on value tracks (we follow it for the timeline itself) | Easing is a property of the segment that starts at a key, as in Vezér-style tracks |
| CSS `cubic-bezier()` | 4-number easing, x in 0..1, y may overshoot | The stored form: `Keyframe.ease = [x1,y1,x2,y2]` (CSS-compatible, so presets share names) |

Decisions / 決定:
- Storage is additive and backward compatible: `Keyframe.interp` gains `"bezier"`, optional `ease`. Old data plays unchanged; no migration needed. Old readers play it as linear.
- Per-key segment easing (not free tangents per key): simple to edit, matches presets. Free in/out tangents with weights can come later if needed.
- Not yet: speed graph, box-select multiple keys, copy/paste keys, zoom/pan of the plot, per-track groups (next version).
