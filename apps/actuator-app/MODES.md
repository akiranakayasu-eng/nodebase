# ソフトアクチュエータ・アプリのモードとプリセット v1（案） / Modes and presets of the soft-actuator app v1 (proposal)

2026-12-29。調べた版は nodebase 200a0fa。まだ決定していない案で、コードは変えていない。 / Checked at nodebase 200a0fa. A proposal, not a decision; no code was changed.

[日本語](#日本語) | [English](#english)

## 日本語

**おすすめ:** Single / Chain / Install & Show / Live を、Build / Motion / Show / Live / Graph の 5 つに替える。開いているパネルは 1 モード 3〜4 枚になる（今は最大 8 か所）。

### 今のモードの問題

- Single: 開いた直後に触手が見えない。ノード網と空の Scope が主役になっている。
- Chain: Single との違いは節の数だけ。8 か所が同時に開く。
- Install & Show: ノード網が触手と時間軸の場所を取り合う。
- Live: 触手も時間軸も Go も無い。

### ワークフロー

| | 仕事 | 手順 |
|---|---|---|
| A | 1 本を設計する | 数値を決める → 線を縮めて曲がりを見る → 計算の曲がりを数値に戻す → 節を 1 から 3 に増やす |
| B | 1 本の動きを作る | 形を選ぶ・作る → つなぐ → ループで見る → 通電の長さを見て直す |
| C | 並べる | 面を選ぶ → 本数・列・ばらつきを決める → 全体を見る |
| D | 演出する | 波と場面を時間軸に置く → 音・人で変える → 通しで見る |
| E | 本番 | ARM → Go → 全体と通電を見張る → 異常なら E-STOP |
| F | 仕組みを組む | ノードを足す → つなぐ → 信号を見る → 学習させる |
| G | 実機を 1 本ずつ試す（まだできない） | 1 本ずつ通電 → 番号を合わせる → 本番へ |

### モードとプリセット

｜ は同じ場所のタブで、先頭が開いている。

| モード | 仕事 | 中央 | 左 | 右 | 下 | 開いている枚数 |
|---|---|---|---|---|---|---|
| Build（設計） | A | Tube 3D | Tube × SMA | Structure | Tube View｜Design View | 4 |
| Motion（動き） | B | Tube 3D｜Pose View | Poses | – | Voltage | 3 |
| Show（演出） | C, D | Swarm 3D｜Swarm | – | Inputs｜Body input｜Inspector | Timeline｜Canvas | 3 |
| Live（本番） | E | Swarm 3D | – | Output | Timeline（再生だけ） | 3 |
| Graph（グラフ） | F | Canvas | Library | Inspector（Help, Tools） | Scope | 4 |

### 1 枚の表: 機能 → ワークフロー → モード → プリセット

| 機能 | 仕事 | モード | 置き場所 | 出典 |
|---|---|---|---|---|
| 構造の数値 10 項目（節の数 1〜3、長さ、直径、曲げ量など） | A | Build | 常時（右） | `unitdesign.ts:16-27, 75` |
| 4 線の縮みで曲げる・A と B の比較・B→A | A | Build | 常時（左） | `tubesim.ts:51-69` |
| 触手 1 本の 3D | A・B | Build, Motion | 常時（中央） | `tube3d.ts:27` |
| 断面図と側面図 | A | Build | 常時（下） | `tubesim.ts:86` |
| 構造の図 | A | Build | タブ（下） | `unitdesign.ts:98` |
| 形・手順・ループ・通電 3 秒超えの警告 | B | Motion | 常時（左） | `posepanel.ts:40-93` |
| 4 線の電圧の時間グラフ | B | Motion | 常時（下） | `drivegraph.ts:28` |
| 動きの側面図 | B | Motion | タブ（中央） | `posepanel.ts:97` |
| 群の 3D（平面・波・うさぎ） | C・D・E | Show, Live | 常時（中央） | `swarmview.ts:153` |
| 群の平面図・1 本の 2 面図 | C | Show | タブ（中央） | `swarmview.ts:151` |
| 時間軸: 場面・マーカー・値・Go | D・E | Show, Live | 常時（下）。Live は再生だけ | `show.ts:26` |
| 音・カメラの入力 | D | Show | 常時（右） | `config.ts:29` |
| 人の深度・骨格の入力 | D | Show | タブ（右） | `config.ts:29` |
| 音・人の特徴のノード（sense, feature, link） | D・F | Show, Graph | ノード | `config.ts:32` |
| 本数・列・ばらつき・波の周期と向き | C | Show | Inspector のタブ（ノードを選ぶ） | `plugin.ts:65, 96` |
| 出力の状態・E-STOP・ARM・偽の実機の違反 | E | Live | 常時（右） | `livepanel.ts:11-48` |
| DMX の詰め込み・上限・実機での見え方（dmx, pack10, realize） | E・F | Graph | ノード | `plugin.ts:185, 296, 303` |
| 動きのノード（motion, unitmotion, track, grid, ripple） | B・F | Graph | ノード | `plugin.ts:119, 132, 142, 259, 270` |
| 体のノード（sma, joint, joint4, platform, leg2, spider8） | F | Graph | ノード | `plugin.ts:30, 50, 153, 169, 219, 236` |
| 標準ノード・自分のパッチ | F | Graph | 常時（左） | `config.ts:32` |
| ノード網・まとめる・ほどく | D・F | Graph, Show | Graph は常時、Show はタブ | `TopBar.tsx:38` |
| 選んだ物の値・説明 | D・F | Graph, Show | Graph は常時、Show はタブ | `App.tsx:309` |
| 信号のグラフ | F | Graph | 常時（下） | `Scope.tsx` |
| 学習と方策（Training, policy） | F | Graph | Inspector の Tools | `panels.ts:55, plugin.ts:204` |
| 線を 1 本ずつ試す（Bench） | G | Graph | Inspector の Tools。実機をつないだら Live の準備へ | `bench.ts:53` |
| Debug・Self-test（開発用） | F | Graph | Inspector の Tools | `App.tsx:309, testlab` |
| Assistant（言葉で操作） | 全部 | 全部 | 設定から足す | `config.ts:107` |
| 自動デモ（Learn） | 全部 | 全部 | ヘッダー | `demo-scenario.ts` |
| Stop all・Simulation/Device/Both・Pause・Step・取り消し | 全部 | 全部 | ヘッダー | `TopBar.tsx:38-46` |
| 開く・保存・最近・全画面・仮想の手 | 全部 | 全部 | OS メニュー | `App.tsx:197-208, fullscreen.tsx:11, handLayer.ts:58` |

出典のファイルは packages/actuator/src、apps/actuator-app、packages/ui/src にある。基盤にあって今は使っていない物: LiveBar、OutputPanel、CueList、patch。

### モードを替えるときに一緒に直すこと

| 時期 | 内容 | 場所 |
|---|---|---|
| 必須 | Poses で作った動きを Voltage・Swarm・群まで流す。今は別の動き（unit.motion）が出る。画面でも、Poses が止まっているのに Tube 3D が曲がっている | `config.ts:55-56, posepanel.ts:29` |
| 必須 | Build の Tube 3D は、スライダーが 0 でも Tube × SMA に従う | `tube3d.ts` |
| 必須 | Live の時間軸は再生と Go だけにする（基盤の live 表示を使う別の種類のパネルを登録） | `TimelinePlayerPanel.tsx:46, 209` |
| 必須 | 自動デモ、modes.test.ts、smoke を同じ PR で新しいモードに直す | `demo-scenario.ts, modes.test.ts` |
| 必須 | 文字切れを直す: Output の 1 行目（幅 1440）、Poses の説明文とボタンの重なり、幅 1200 以下の Show の右タブ名 | `livepanel.ts, posepanel.ts` |
| 次 | 本数・列・ばらつき・波をまとめた「Array」パネルを作り、Show の右の先頭に置く | `plugin.ts:65, 96` |
| 次 | Poses と時間軸をファイルに保存する | `posepanel.ts:11, show.ts:8` |
| 次 | 1 本の絵 5 種類（Tube 3D、Tube View、Design View、Pose View、Swarm の 1 本表示）を 2 種類にまとめる | `tubesim.ts:86, unitdesign.ts:98, posepanel.ts:97` |
| 実機の前 | Live に「準備」の配置を足す（Bench、番号合わせ）。E-STOP はどのモードでも押せるようヘッダーへ。Stop all で 0 を送り切る | `bench.ts:53, livepanel.ts:23, virtualrig.ts` |

違いはアプリのプラグインで足す。基盤にアプリの処理は入れず、基盤を直すときは基盤のパッケージ自体を直す。

### 比べた案

- **A. 5 モード: Build / Motion / Show / Live / Graph（おすすめ）** 仕事ごとに見る物が 3〜4 枚に収まる。ノード網と学習に居場所がある。
- **B. 4 モード: Graph を作らない** 数は今と同じ。Library・Scope・学習は設定から足すことになり、見つけにくい。
- **C. 今の 4 モードの名前のまま、パネルだけ減らす** 覚え直しは要らない。Single と Chain は節の数が違うだけなので、同じパネルが 2 つのモードに重なる。

### 確かめたこと

- 実アプリに 5 モードの配置を当て、幅 900〜1920px の 9 通りで開いた。ページの横はみ出しは 0、モード欄のボタンはどのモードでも同じ位置。
- 幅 1200px 以下で Show の右のタブ名が、1100px 以下で Graph の Library が、1000px 以下で Build の Tube × SMA が省略される。
- 案を書いた側の見直しを 1 回した。Show の右の先頭を Inspector から Inputs に替えた（ノードを選ばないと Inspector が空のため）。別スレッドの確認はこれから。
- 実機には何も送っていない。Poses を群に流すなど、上の「必須」はまだ動かして確かめていない。
- 曲げ量・時定数・電源 5V は仮の値のまま。

## English

**Recommendation:** replace Single / Chain / Install & Show / Live with Build / Motion / Show / Live / Graph. Each mode then has 3 to 4 open panels (today up to 8 areas).

### What is wrong today

- Single: no tentacle is visible at first; the node graph and an empty Scope lead.
- Chain: differs from Single only in segment count, and opens 8 areas at once.
- Install & Show: the node graph competes with the crowd and the timeline.
- Live: no tentacles, no timeline, no Go.

### Workflow

| | Job | Steps |
|---|---|---|
| A | Design one tentacle | Set numbers → contract wires and look → write the bend back → grow from 1 to 3 segments |
| B | Make one unit move | Pick or make shapes → chain them → loop → check wire-on time |
| C | Arrange many | Pick a surface → count, columns, variation → look at the whole |
| D | Author the show | Put waves and scenes on the time axis → drive by sound and people → run through |
| E | Perform | ARM → Go → watch the whole and the current → E-STOP if wrong |
| F | Wire the logic | Add nodes → connect → read signals → train |
| G | Test real units one by one (not possible yet) | Energise one by one → match addresses → go to Live |

### Modes and presets

｜ means tabs in one place; the first is open.

| Mode | Jobs | Centre | Left | Right | Bottom | Open panels |
|---|---|---|---|---|---|---|
| Build | A | Tube 3D | Tube × SMA | Structure | Tube View｜Design View | 4 |
| Motion | B | Tube 3D｜Pose View | Poses | – | Voltage | 3 |
| Show | C, D | Swarm 3D｜Swarm | – | Inputs｜Body input｜Inspector | Timeline｜Canvas | 3 |
| Live | E | Swarm 3D | – | Output | Timeline (playback only) | 3 |
| Graph | F | Canvas | Library | Inspector（Help, Tools） | Scope | 4 |

### One table: feature → workflow → mode → preset

| Feature | Job | Mode | Place | Source |
|---|---|---|---|---|
| Structure: 10 numbers | A | Build | open, right | `unitdesign.ts:16-27, 75` |
| Tube × SMA: bend by wire contraction, B→A | A | Build | open, left | `tubesim.ts:51-69` |
| Tube 3D | A・B | Build, Motion | open, centre | `tube3d.ts:27` |
| Tube View | A | Build | open, bottom | `tubesim.ts:86` |
| Design View | A | Build | tab, bottom | `unitdesign.ts:98` |
| Poses: shapes, clip, loop, wire-on warning | B | Motion | open, left | `posepanel.ts:40-93` |
| Voltage | B | Motion | open, bottom | `drivegraph.ts:28` |
| Pose View | B | Motion | tab, centre | `posepanel.ts:97` |
| Swarm 3D | C・D・E | Show, Live | open, centre | `swarmview.ts:153` |
| Swarm (2D) | C | Show | tab, centre | `swarmview.ts:151` |
| Timeline: scenes, markers, values, Go | D・E | Show, Live | open, bottom; playback only in Live | `show.ts:26` |
| Inputs: sound, camera | D | Show | open, right | `config.ts:29` |
| Body input | D | Show | tab, right | `config.ts:29` |
| sense / feature / link nodes | D・F | Show, Graph | nodes | `config.ts:32` |
| Count, columns, variation, wave (swarm, wave4) | C | Show | Inspector tab (select the node) | `plugin.ts:65, 96` |
| Output: E-STOP, ARM, virtual-rig violations | E | Live | open, right | `livepanel.ts:11-48` |
| dmx, pack10, realize nodes | E・F | Graph | nodes | `plugin.ts:185, 296, 303` |
| motion, unitmotion, track, grid, ripple | B・F | Graph | nodes | `plugin.ts:119, 132, 142, 259, 270` |
| sma, joint, joint4, platform, leg2, spider8 | F | Graph | nodes | `plugin.ts:30, 50, 153, 169, 219, 236` |
| Library: standard nodes, My patches | F | Graph | open, left | `config.ts:32` |
| Canvas, Group / Ungroup | D・F | Graph, Show | open in Graph, tab in Show | `TopBar.tsx:38` |
| Inspector, Help | D・F | Graph, Show | open in Graph, tab in Show | `App.tsx:309` |
| Scope | F | Graph | open, bottom | `Scope.tsx` |
| Training, policy | F | Graph | Inspector > Tools | `panels.ts:55, plugin.ts:204` |
| Bench: one wire at a time | G | Graph | Inspector > Tools; moves to Live setup once hardware is connected | `bench.ts:53` |
| Debug, Self-test (development) | F | Graph | Inspector > Tools | `App.tsx:309, testlab` |
| Assistant | all | all | added from settings | `config.ts:107` |
| Auto demo (Learn) | all | all | header | `demo-scenario.ts` |
| Stop all, Simulation/Device/Both, Pause, Step, Undo | all | all | header | `TopBar.tsx:38-46` |
| Open, Save, Recent, full screen, virtual hands | all | all | OS menu | `App.tsx:197-208, fullscreen.tsx:11, handLayer.ts:58` |

Sources are in packages/actuator/src, apps/actuator-app and packages/ui/src. In the base but unused here: LiveBar, OutputPanel, CueList, patch.

### Work that must go with the change

| When | What | Where |
|---|---|---|
| must | Send the Poses clip to Voltage, Swarm and the crowd. Today they show another motion (unit.motion): Tube 3D bends while Poses is stopped | `config.ts:55-56, posepanel.ts:29` |
| must | In Build, Tube 3D follows Tube × SMA even when the sliders are 0 | `tube3d.ts` |
| must | Live gets a playback-and-Go timeline (register a second kind that uses the base's live view) | `TimelinePlayerPanel.tsx:46, 209` |
| must | Update the auto demo, modes.test.ts and smoke in the same PR | `demo-scenario.ts, modes.test.ts` |
| must | Fix cut text: first line of Output (1440 px), Poses intro overlapping the buttons, right tab names of Show at 1200 px and below | `livepanel.ts, posepanel.ts` |
| next | An Array panel for count, columns, variation and wave, first on the right of Show | `plugin.ts:65, 96` |
| next | Save Poses and the timeline in the project file | `posepanel.ts:11, show.ts:8` |
| next | Merge five pictures of one tentacle into two | `tubesim.ts:86, unitdesign.ts:98, posepanel.ts:97` |
| before hardware | Add a Setup arrangement to Live (Bench, addressing), move E-STOP to the header, and make Stop all send zeros | `bench.ts:53, livepanel.ts:23, virtualrig.ts` |

App differences stay in the app's plugins; the base gets no app-specific logic, and base improvements go into the base package itself.

### Options compared

- **A. Five modes (recommended)** Each job fits in 3 to 4 open panels, and wiring and training have a home.
- **B. Four modes, no Graph** Same count as today, but Library, Scope and training must be added by hand.
- **C. Keep today's names, fewer panels** Nothing to relearn, but Single and Chain differ only in segment count, so panels repeat.

### What was checked

- The five arrangements were applied to the real app at nine widths from 900 to 1920 px: no sideways page overflow, and the mode buttons stay in the same place in every mode.
- Tab names are shortened at 1200 px and below (right side of Show), 1100 px and below (Library in Graph) and 1000 px and below (Tube × SMA in Build).
- The author reviewed the proposal once and moved Inputs ahead of Inspector in Show, because Inspector is empty until a node is selected. An independent check in another thread is still to come.
- Nothing was sent to hardware. The items marked must are not built or tested yet.
- Bend, time constants and the 5 V supply are still provisional values.
