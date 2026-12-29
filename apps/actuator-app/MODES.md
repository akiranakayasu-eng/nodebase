# ソフトアクチュエータ・アプリのモードとプリセット v1.2（案） / Modes and presets of the soft-actuator app v1.2 (proposal)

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
| A | 1 本を設計する | 数値を決める → 線を縮めて曲がりを見る → 縮み率を実測したあとなら、計算の曲がりを数値に戻す → 節を 1 から 3 に増やす |
| B | 1 本の動きを作る | 形を選ぶ・作る → つなぐ → ループで見る → 通電の長さを見て直す |
| C | 並べる | 面を選ぶ → 本数・列・ばらつきを決める → 全体を見る |
| D | 演出する | 波の切り替えを時間軸に置く → 音・人で変える → 通しで見る |
| E | 本番 | ARM → Go → 全体と通電を見張る → 異常なら E-STOP |
| F | 仕組みを組む | ノードを足す → つなぐ → 信号を見る → 学習させる |
| G | 実機を 1 本ずつ試す（まだできない） | 1 本ずつ通電 → 番号を合わせる → 本番へ |

### モードとプリセット

｜ は同じ場所のタブで、先頭が開いている。

| モード | 仕事 | 中央 | 左 | 右 | 下 | 開いている枚数 |
|---|---|---|---|---|---|---|
| Build（設計） | A | Tube 3D | Tube × SMA | Structure | Tube View｜Design View | 4 |
| Motion（動き） | B | Tube 3D｜Pose View | Poses | – | Voltage | 3 |
| Show（演出） | C, D | Swarm 3D | – | Array｜Inputs｜Body input｜Inspector | Timeline｜Canvas | 3 |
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
| 1 本の 2 面図（群の側は Swarm 3D と同じ絵） | B | Motion | 設定から足す | `swarmview.ts:151` |
| 時間軸: マーカー・値のキー・Go（場面を足す機能は未接続） | D・E | Show, Live | 常時（下）。Live は再生だけ | `show.ts:26` |
| 音・カメラの入力 | D | Show | 常時（右） | `config.ts:29` |
| 人の深度・骨格の入力 | D | Show | タブ（右） | `config.ts:29` |
| 音・人の特徴のノード（sense, feature, link） | D・F | Show, Graph | ノード | `config.ts:32` |
| 本数・列・ばらつき・波の周期と向き | C | Show | 新しい Array パネル（右の先頭）。今は 3 つのノードを同じ値にする必要がある | `plugin.ts:65, 96` |
| 出力の状態・E-STOP・ARM・偽の実機の違反 | E | Live | 常時（右） | `livepanel.ts:11-48` |
| DMX の詰め込み・上限・実機での見え方（dmx, pack10, realize） | E・F | Graph | ノード | `dmx plugin.ts:303, pack10 :185, realize :296` |
| 動きのノード（motion, unitmotion, track, grid, ripple） | B・F | Graph | ノード | `plugin.ts:119, 132, 142, 259, 270` |
| 体のノード（sma, joint, joint4, platform, leg2, spider8） | F | Graph | ノード | `sma plugin.ts:30, joint :169, joint4 :50, platform :153, leg2 :219, spider8 :236` |
| 標準ノード・自分のパッチ | F | Graph | 常時（左） | `config.ts:32` |
| ノード網・まとめる・ほどく | D・F | Graph, Show | Graph は常時、Show はタブ | `TopBar.tsx:60` |
| 選んだ物の値・説明 | D・F | Graph, Show | Graph は常時、Show はタブ | `App.tsx:313` |
| 信号のグラフ | F | Graph | 常時（下） | `Scope.tsx` |
| 学習と方策（Training, policy） | F | Graph | Inspector の Tools | `panels.ts:55, plugin.ts:204` |
| 線を 1 本ずつ試す（Bench） | G | Graph | Inspector の Tools。実機をつないだら Live の準備へ | `bench.ts:53` |
| Debug・Self-test（開発用） | F | Graph | Inspector の Tools | `App.tsx:314, testlab` |
| Assistant（言葉で操作） | 全部 | 全部 | 設定から足す | `config.ts:99` |
| 自動デモ（Learn） | 全部 | 全部 | ヘッダー | `demo-scenario.ts` |
| Stop all・Simulation/Device/Both・Pause・Step・取り消し | 全部 | 全部 | ヘッダー | `TopBar.tsx:46-62` |
| 新規・開く・保存・最近・全画面・仮想の手 | 全部 | 全部 | OS メニュー。開く・保存はヘッダーにも | `App.tsx:197-208, TopBar.tsx:58-59, fullscreen.tsx:11, handLayer.ts:58` |
| Tube × SMA の形を Poses に取り込む | A・B | Motion | Poses の中 | `posepanel.ts:63` |
| 実機の出力の表示・グラフを止めて時刻線で読む | B | Motion | Voltage の中 | `drivegraph.ts:47-49` |
| 触手の太さの表示 | C | Show | Swarm 3D の中 | `swarmview.ts:109` |
| 連続通電 6 秒で切り、6 秒休む保護（送る側） | E | 全部 | 自動（画面なし） | `dmx.ts:10, virtualrig.ts:7-25` |
| 言語・明暗・設定・UI の調整 | 全部 | 全部 | ヘッダー | `TopBar.tsx` |

出典のファイルは packages/actuator/src、apps/actuator-app、packages/ui/src にある。基盤にあって今は使っていない物: LiveBar、OutputPanel、CueList、patch。

### モードを替えるときに一緒に直すこと

| 時期 | 内容 | 場所 |
|---|---|---|
| 必須 | Live の Go で始まるようにする。頭に停止キューを置き、起動・読み込み・頭出しのときに jumpToCue でそのキューに止めておく（Go は今より後ろのキューしか探さないため）。起動時の自動再生はやめる。終わりまで行ったら停止キューで止まらずに繰り返す（今と同じ） | `show.ts:10, 20-22, engine.ts:97` |
| 必須 | ARM だけでは通電しない。Go までは実機へ送る側（show.dmx）だけを 0 にし、画面の群は動かしたままにする。Live を離れたら ARM を切る | `dmx.ts:62, livepanel.ts:26` |
| 必須 | Live の時間軸は編集できない別の種類のパネルにし、testId も分ける | `show.ts:26, TimelinePlayerPanel.tsx:45-47` |
| 必須 | Motion では、止まっているときは選んだ形を、再生中は手順を、Tube 3D と Voltage の両方に出す。再生・停止と時計は 1 つにそろえる | `posepanel.ts:13-31, plugin.ts:138, config.ts:55-56` |
| 必須 | Poses の動きを群の動きの 1 つとして選べるようにし、波の向きに沿って 1 本ずつ時間をずらす（提案。見え方は動いた画面で決める） | `config.ts:47-53` |
| 必須 | モードを替えたら Poses の再生を止め、Build の絵は Tube × SMA だけに従わせる | `posepanel.ts:13-16, 68, tubesim.ts:11, 24, tube3d.ts:61` |
| 必須 | Swarm 3D を枠いっぱいに描く。今は高さ 150px しか描かれない | `swarmview.ts:107` |
| 必須 | 本数・列・ばらつき・波をまとめた Array パネルを作り、3 つのノードを一度に変える。別々に変えると計算が壊れる | `plugin.ts:100, swarmview.ts:83` |
| 必須 | Poses と時間軸をファイルに保存する。今は閉じると消え、作った物が本番に届かない | `posepanel.ts:10-11, show.ts:2` |
| 必須 | Live の群は、実機へ出す指令（1 度に 1 線、通電の上限 20%）での見え方と、理想の動きを切り替えられるようにする。指令での曲がりは仮と示す（20% の通電でどれだけ曲がるかの出典が無い）。形を変えるボタンは Live で出さない | `plugin.ts:296-299, dmx.ts:24-27, swarmview.ts:108` |
| 必須 | モードの定義: Canvas の無い Build・Motion・Live に without: [canvas] を付ける。自動デモ、試験、古いモード名を見ている所も同じ PR で直す | `modes.ts:37, config.ts:103, demo-scenario.ts, modes.test.ts` |
| 必須 | 文字切れを直す: Output の 1 行目（幅 1440）、Poses の説明文とボタンの重なり、狭い幅での Show の右タブ名 | `livepanel.ts, posepanel.ts` |
| 次 | 時間軸に場面を足せるようにする | `show.ts:26` |
| 次 | Live に音・カメラの入力の状態を小さく出す | `config.ts:49-53` |
| 次 | 1 本の絵 5 種類（Tube 3D、Tube View、Design View、Pose View、Swarm の 1 本表示）を 2 種類にまとめる | `tubesim.ts:86, unitdesign.ts:98, posepanel.ts:97` |
| 次 | 通電の警告 3 秒と送る側の上限 6 秒を 1 か所にまとめ、仮の値と示す | `posepanel.ts:85, dmx.ts:10` |
| 実機の前 | E-STOP と ARM の状態を、アプリの差し込み口からヘッダーに出す。Stop all で 0 を送り切る処理をアプリにつなぐ。Live に準備の配置（Bench、番号合わせ）を足す | `config.ts:72, dmx.ts:55-59, bench.ts:53` |

違いはアプリのプラグインで足す。基盤にアプリの処理は入れず、基盤を直すときは基盤のパッケージ自体を直す。

### 比べた案

- **A. 5 モード: Build / Motion / Show / Live / Graph（おすすめ）** 仕事ごとに見る物が 3〜4 枚に収まる。ノード網と学習に居場所がある。
- **B. 4 モード: Graph を作らない** 数は今と同じ。Library・Scope・学習は設定から足すことになり、見つけにくい。
- **C. 今の 4 モードの名前のまま、パネルだけ減らす** 覚え直しは要らない。Single と Chain は節の数が違うだけなので、同じパネルが 2 つのモードに重なる。

### 確かめたこと

- 実アプリに 5 モードの配置を当て、幅 900〜1920px の 9 通りで開いた。ページの横はみ出しは 0、モード欄のボタンはどのモードでも同じ位置。
- 幅 1200px 以下で Show の右のタブ名が、1100px 以下で Graph の Library が、1000px 以下で Build の Tube × SMA が省略される。
- 別スレッドの Opus が、出典の行と実際の操作を確かめた。5 モードの分け方とパネル数は良く、Live と Motion は配置だけでは動かないという結果で、指摘（高 5・中 7・低 6）をこの版に反映した。反映した所も同じスレッドが読み直し、残った 3 点を直した。Array を足した Show の画面は、作ったあとに確かめる。
- 実機には何も送っていない。上の「必須」はまだ作っていない。
- 仮の値: 節の長さ 110 mm、曲げ量 13 mm、縮み率 4%、線の位置 1.5 mm、時定数、機械応答 0.25 秒、電源 5V、警告 3 秒、上限 6 秒と 20%。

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
| A | Design one tentacle | Set numbers → contract wires and look → write the bend back once contraction is measured → grow from 1 to 3 segments |
| B | Make one unit move | Pick or make shapes → chain them → loop → check wire-on time |
| C | Arrange many | Pick a surface → count, columns, variation → look at the whole |
| D | Author the show | Put wave changes on the time axis → drive by sound and people → run through |
| E | Perform | ARM → Go → watch the whole and the current → E-STOP if wrong |
| F | Wire the logic | Add nodes → connect → read signals → train |
| G | Test real units one by one (not possible yet) | Energise one by one → match addresses → go to Live |

### Modes and presets

｜ means tabs in one place; the first is open.

| Mode | Jobs | Centre | Left | Right | Bottom | Open panels |
|---|---|---|---|---|---|---|
| Build | A | Tube 3D | Tube × SMA | Structure | Tube View｜Design View | 4 |
| Motion | B | Tube 3D｜Pose View | Poses | – | Voltage | 3 |
| Show | C, D | Swarm 3D | – | Array｜Inputs｜Body input｜Inspector | Timeline｜Canvas | 3 |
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
| Swarm: two views of one tentacle (its crowd side is the same picture as Swarm 3D) | B | Motion | added from settings | `swarmview.ts:151` |
| Timeline: markers, value keys, Go (adding scenes is not connected yet) | D・E | Show, Live | open, bottom; playback only in Live | `show.ts:26` |
| Inputs: sound, camera | D | Show | open, right | `config.ts:29` |
| Body input | D | Show | tab, right | `config.ts:29` |
| sense / feature / link nodes | D・F | Show, Graph | nodes | `config.ts:32` |
| Count, columns, variation, wave (swarm, wave4) | C | Show | new Array panel, first on the right; today three nodes must be set to the same value | `plugin.ts:65, 96` |
| Output: E-STOP, ARM, virtual-rig violations | E | Live | open, right | `livepanel.ts:11-48` |
| dmx, pack10, realize nodes | E・F | Graph | nodes | `dmx plugin.ts:303, pack10 :185, realize :296` |
| motion, unitmotion, track, grid, ripple | B・F | Graph | nodes | `plugin.ts:119, 132, 142, 259, 270` |
| sma, joint, joint4, platform, leg2, spider8 | F | Graph | nodes | `sma plugin.ts:30, joint :169, joint4 :50, platform :153, leg2 :219, spider8 :236` |
| Library: standard nodes, My patches | F | Graph | open, left | `config.ts:32` |
| Canvas, Group / Ungroup | D・F | Graph, Show | open in Graph, tab in Show | `TopBar.tsx:60` |
| Inspector, Help | D・F | Graph, Show | open in Graph, tab in Show | `App.tsx:313` |
| Scope | F | Graph | open, bottom | `Scope.tsx` |
| Training, policy | F | Graph | Inspector > Tools | `panels.ts:55, plugin.ts:204` |
| Bench: one wire at a time | G | Graph | Inspector > Tools; moves to Live setup once hardware is connected | `bench.ts:53` |
| Debug, Self-test (development) | F | Graph | Inspector > Tools | `App.tsx:314, testlab` |
| Assistant | all | all | added from settings | `config.ts:99` |
| Auto demo (Learn) | all | all | header | `demo-scenario.ts` |
| Stop all, Simulation/Device/Both, Pause, Step, Undo | all | all | header | `TopBar.tsx:46-62` |
| New, Open, Save, Recent, full screen, virtual hands | all | all | OS menu; Open and Save also in the header | `App.tsx:197-208, TopBar.tsx:58-59, fullscreen.tsx:11, handLayer.ts:58` |
| Copy a shape from Tube × SMA into Poses | A・B | Motion | inside Poses | `posepanel.ts:63` |
| Real output view, pause and read at a time line | B | Motion | inside Voltage | `drivegraph.ts:47-49` |
| Tentacle thickness | C | Show | inside Swarm 3D | `swarmview.ts:109` |
| Guard: cut after 6 s on, rest 6 s (sender side) | E | all | automatic, no panel | `dmx.ts:10, virtualrig.ts:7-25` |
| Language, theme, preferences, UI adjustment | all | all | header | `TopBar.tsx` |

Sources are in packages/actuator/src, apps/actuator-app and packages/ui/src. In the base but unused here: LiveBar, OutputPanel, CueList, patch.

### Work that must go with the change

| When | What | Where |
|---|---|---|
| must | Make Go start the show in Live: put a stop cue at the head and park on it with jumpToCue at launch, load and rewind, because Go only looks for later cues. No autoplay at launch. At the end the show loops without stopping on that cue, as today | `show.ts:10, 20-22, engine.ts:97` |
| must | ARM alone must not energise: only the device side (show.dmx) stays 0 until Go while the crowd on screen keeps moving; leaving Live disarms | `dmx.ts:62, livepanel.ts:26` |
| must | Live gets its own non-editable timeline kind with its own testId | `show.ts:26, TimelinePlayerPanel.tsx:45-47` |
| must | In Motion, Tube 3D and Voltage show the selected pose when stopped and the clip when playing, on one shared play state and clock | `posepanel.ts:13-31, plugin.ts:138, config.ts:55-56` |
| must | Offer the Poses clip as one of the crowd motions, delayed tentacle by tentacle along the wave (a proposal, to be judged on screen) | `config.ts:47-53` |
| must | Leaving Motion stops the clip, and the pictures in Build follow Tube × SMA only | `posepanel.ts:13-16, 68, tubesim.ts:11, 24, tube3d.ts:61` |
| must | Draw Swarm 3D over its whole panel; today it is only 150 px high | `swarmview.ts:107` |
| must | Build an Array panel for count, columns, variation and wave that sets three nodes at once; changing them one by one breaks the calculation | `plugin.ts:100, swarmview.ts:83` |
| must | Save Poses and the timeline in the project file; today they are lost on closing and never reach Live | `posepanel.ts:10-11, show.ts:2` |
| must | In Live, switch the crowd between the ideal motion and how it looks under the commands sent to the device (one wire at a time, 20% duty cap). Mark that bend as provisional, since no source says how far 20% duty bends. Hide the shape buttons | `plugin.ts:296-299, dmx.ts:24-27, swarmview.ts:108` |
| must | Mode definitions: Build, Motion and Live need without: [canvas]. Fix the auto demo, tests and old mode ids in the same PR | `modes.ts:37, config.ts:103, demo-scenario.ts, modes.test.ts` |
| must | Fix cut text: first line of Output (1440 px), Poses intro overlapping the buttons, right tab names of Show at narrow widths | `livepanel.ts, posepanel.ts` |
| next | Allow adding scenes on the timeline | `show.ts:26` |
| next | Show the state of sound and camera input in Live | `config.ts:49-53` |
| next | Merge five pictures of one tentacle into two | `tubesim.ts:86, unitdesign.ts:98, posepanel.ts:97` |
| next | Keep the 3 s warning and the 6 s limit in one place, marked provisional | `posepanel.ts:85, dmx.ts:10` |
| before hardware | Put E-STOP and the ARM state in the header through the app's slot, connect the zero-frame routine to Stop all, and add a Setup arrangement to Live (Bench, addressing) | `config.ts:72, dmx.ts:55-59, bench.ts:53` |

App differences stay in the app's plugins; the base gets no app-specific logic, and base improvements go into the base package itself.

### Options compared

- **A. Five modes (recommended)** Each job fits in 3 to 4 open panels, and wiring and training have a home.
- **B. Four modes, no Graph** Same count as today, but Library, Scope and training must be added by hand.
- **C. Keep today's names, fewer panels** Nothing to relearn, but Single and Chain differ only in segment count, so panels repeat.

### What was checked

- The five arrangements were applied to the real app at nine widths from 900 to 1920 px: no sideways page overflow, and the mode buttons stay in the same place in every mode.
- Tab names are shortened at 1200 px and below (right side of Show), 1100 px and below (Library in Graph) and 1000 px and below (Tube × SMA in Build).
- An independent Opus thread checked the source lines and operated the app. It found the five modes and panel counts sound, but Live and Motion do not work through layout alone. Its findings (5 high, 7 medium, 6 low) are reflected here. The same thread reread the changes and the last three points were fixed. The Show screen with Array will be checked once it is built.
- Nothing was sent to hardware. The items marked must are not built or tested yet.
- Provisional values: segment length 110 mm, bend 13 mm, contraction 4%, wire offset 1.5 mm, time constants, mechanical response 0.25 s, supply 5 V, the 3 s warning, and the 6 s and 20% limits.
