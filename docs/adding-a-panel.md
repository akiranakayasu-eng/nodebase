# 新しい種類のパネルを足す / Adding a panel kind

[日本語](#日本語) | [English](#english)

## 日本語
1. **登録**: プラグインの `PanelDef`（`id` / `title` / `icon` / `minSize` / `slot: "own"` / `maxInstances: 1`）。React で書くなら `reactPanel(def, (api, instance) => <… />)`（`@nodebase/ui`）。各種類は 1 つまで、使用中は選べない（入れ替えなし、移動はタブのドラッグだけ）。
2. **文言**: 英語が既定、`tr("日本語", "English")` で日英切替。UI の文字を直書きしない。
3. **位置が動かない**: 値・状態・文言が変わっても他の部品の位置・幅が動かない。可変の数字は `MonoValue`（等幅・固定幅）、状態で文言が変わるボタンは `StatusButton` の `labels`（幅を確保）、メッセージ欄は `FieldRow` の `hintWidth`。押して出る一覧は重ねて表示。
4. **部品**（すべて `@nodebase/ui`）: `FieldRow`（左ラベル・同じ行の右に部品）、`TextField`（Enter か外へ出たときに確定、`invalid` で赤枠、`mono`）、`ChoiceButton`（3 つ以上から選ぶ。一覧から選ぶまで値は変わらない）、`ToggleButton` / `StatusButton`（variant: default / toggle / danger / status。接続状態は `status`）、`ActionButton`、`SubTabs`（パネル内のタブ）。
5. **色**: 色・寸法は `var(--nb-*)` のトークンだけ（`tools/check-tokens.sh` が検査）。アプリ名・アプリ固有の処理は基盤に入れない。
6. **試験**: 見た目と操作は基盤側（`apps/shell/scripts/criteria.mjs`、部品のデモは `#subtabs-demo` / `#fields-demo`）、パネルの中身はアプリ側。

## English
1. **Register**: a plugin `PanelDef` (`id` / `title` / `icon` / `minSize` / `slot: "own"` / `maxInstances: 1`). In React use `reactPanel(def, (api, instance) => <… />)` from `@nodebase/ui`. One instance per kind; a kind in use cannot be chosen again (no swapping; moving is only by dragging the tab).
2. **Text**: English by default, `tr("日本語", "English")` for the ja/en switch. No hard-coded UI strings.
3. **Nothing moves**: values, states and labels never move or resize other parts. Changing numbers use `MonoValue` (monospaced, fixed width); buttons whose text changes use `StatusButton` `labels` (width reserved); message areas use `FieldRow` `hintWidth`. Lists that open are drawn over the UI.
4. **Parts** (all from `@nodebase/ui`): `FieldRow` (label left, control right, one row), `TextField` (commits on Enter / blur, `invalid` = red frame, `mono`), `ChoiceButton` (one of three or more; the value changes only when picked in the list), `ToggleButton` / `StatusButton` (variants default / toggle / danger / status; connection state uses `status`), `ActionButton`, `SubTabs` (tabs inside a panel).
5. **Colours**: only `var(--nb-*)` tokens (checked by `tools/check-tokens.sh`). No app names or app-specific logic in the base.
6. **Tests**: look and interaction in the base (`apps/shell/scripts/criteria.mjs`; component demos at `#subtabs-demo` / `#fields-demo`); the panel's contents in the app.


## Workspaces (working modes) / ワークスペース

Register the modes of the app once at start-up (the base knows no app names; the id only keys storage):

```ts
import { registerWorkspaces } from "../../packages/ui/src";
registerWorkspaces("my-app", [
  { id: "edit",  ja: "編集", en: "Edit",  areas: { main: ["canvas"], left: ["library"], right: ["inspector"], bottom: ["scope"] } },
  { id: "watch", ja: "監視", en: "Watch", areas: { main: ["canvas"], bottom: ["scope"], bottomRatio: 0.4 } },
]);
```

- `areas` lists panel kinds per region (`main`, `left`, `right`, `top`, `bottom`; optional `*Ratio`); or give a ui-core `layout` JSON. Plugin panels use their own id. The Header is always added on top.
- The Header shows a switch when two or more modes are registered. The arrangement the user makes in a mode is remembered for that mode; "Reset layout" resets the current mode only.
- `without: ["canvas"]` on a mode lets that mode leave out a panel the app normally requires.
- A plugin that cannot import the package can call `window.nodebaseWorkspaces.register(appId, defs)`.
- Header version text: pass `headerNote` / `headerNoteChars` to `makeLayout` (monospaced, fixed width; nothing moves when it changes).


## Cue list, chase and layers (lighting apps) / キュー・チェイス・層

```ts
import { CueListPlayer, Chase } from "../../packages/timeline-core/src";
import { mixLayers } from "../../packages/lighting/src";
import { cueListPanel } from "../../packages/ui/src";
const resolve = (lookId: string) => myLooks[lookId];            // the app's own Look -> { "fixture.attr": 0..1 }
const player = new CueListPlayer(cues, resolve);                  // cues: { id, name, ref, fade, delay?, follow? }[]
const chase = new Chase(steps, resolve, { bpm: 120 });            // chase.tap(now), chase.beat(), chase.advance(dt)
// every frame: player.advance(dt); chase.advance(dt); out = mixLayers([{ id: "cues", values: player.values() }, { id: "chase", values: chase.values(), opacity: 0.5 }])
const panel = cueListPanel({ player, looks: () => [{ id, name }], onChange: save });   // register it as a plugin panel
```
- Keys are `"<fixture>.<attribute>"`; `dim`, `dimmer`, `intensity`, `master` are HTP, the rest LTP (pass your own `isHtp` to change).
- A Look is the app's: the base only lists names and passes the ref back to `resolve`. Keep the cue list in the app's own field (`app.<appId>`).


## Colour picker and palette / 色指定

```tsx
import { ColorPicker, colorPanel } from "../../packages/ui/src";
<ColorPicker value={hex} onChange={setHex} paletteKey="my-app" />                  // embed (e.g. instead of R/G/B sliders)
const panel = colorPanel({ get: () => state.color, set: (hex) => (state.color = hex), paletteKey: "my-app",
  extensions: [{ id: "cct", ja: "色温度", en: "Temperature", render: (hex, set) => <MyTemperatureSlider value={hex} onChange={set} /> }] });  // or register it as a plugin panel
```
- Colours are `"#rrggbb"`. The custom palette (max 12) is kept in localStorage under `nodebase.palette.<paletteKey>`; pass `palette` and `onPalette` to keep it in the app's own saved data instead (`parsePalette` reads a saved list back safely).
- Extra controls (colour temperature, gels, …) are plugin rows; the base draws one fixed-height row for each.


## Live inputs: microphone and camera / ライブ入力

```ts
import { sensePlugin, sensePanel } from "../../packages/ui/src";
// plugins: [..., sensePlugin]  -> nodes sense.audio.level / .bands / .beat and sense.camera.motion (Library: Input/Audio, Input/Camera)
const inputs = sensePanel();                     // the Inputs panel; register it as a plugin panel
```
- Nothing starts by itself: the person switches an input on in the panel and the browser asks for permission. No sound or picture is stored or sent.
- Outputs are 0..1 values read when the engine ticks (`timeDependent`). `sense.audio.beat` pulses on every beat; `bpm` is 0 until the tempo is known.
- What the values drive (a box colour, a valve, a lamp) is the app's plugin: connect the node outputs in the graph.

### Per-mode accent colour / モード別アクセント色
`registerWorkspaces(appId, [{ id, ja, en, areas, accent: "#b04ae0" }])` — the mode's accent (switch selection, tab underlines, thin top line). Leave `accent` out to keep the normal colour. / `accent` を指定したモードだけ色が変わる。省略すると元の色。

### Depth / skeleton input / 深度・骨格の入力
`bodyPlugin` (nodes `sense.body.presence|center|joint|hands`) + `bodyPanel()` (address + Connect, or Load… a recording). `connectBody("ws://host:9101")` or `playBodyRecording(jsonlText)`; no sensor needed for tests. Joint index 0..31 = `BODY_JOINTS` (26 head, 8 hand_l, 15 hand_r; y points DOWN). / センサーが無いときは録画（1 行 1 コマの JSON）を読み込んで試験する。

### Features and links for interactive input / 特徴ノードと連動ノード
`bodyFeaturesPlugin` (feature.speed / height / spread / zone / energy / distance, read the body input) and `linkPlugin` (link.smooth / map / trigger / hold / quantize, work on any number). Typical chain: `sense.body.*` → `feature.energy` → `link.smooth` → `link.map` → an output (lamp level, OSC value); `feature.zone.enter` → `link.trigger` → a scene change. Smoothing trades calm for delay: keep `attack` short for things that must react at once. / 動きに即応させたい値は attack を短く。
### 3D stage from a layout list / 配置の一覧から 3D ステージ
```ts
import { createStagePanel } from "@nodebase/lighting";
host.registerPanel(createStagePanel({
  scene: () => ({ room: { width: 5.5, depth: 7.5, height: 3 }, haze: 0.4, lights: [{ id: "a", position: [0, 3, -1], pan: 0, tilt: 20, shape: "round", beamDeg: 28 }], people: [{ x: 0, z: 0.5 }] }),
  looks: () => ({ a: { intensity: 1, color: [1, 0.4, 0.2] } }),   // every frame
}));
```
Fixture / app names stay in the app; the base only knows id, place, aim, shape. / 灯体名・アプリ名は基盤に持ち込まない。
