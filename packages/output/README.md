# @nodebase/output 0.1.0

[日本語](#日本語) | [English](#english)

## 日本語
DMX 系の出力部品（アプリ名なし）。sACN（E1.31、優先度・同期・終了通知・unicast/multicast）、Art-Net、ENTTEC DMX USB Pro（シリアルは差し込み式、再接続つき）、フレームレート制限。試験は偽のソケット・偽のシリアルだけで、実機には何も送りません。実機の接続は、使うアプリが許可を得てから。`serialport` は使うアプリ側で入れます。
- `createSender({ priority })`: `sendSacn(u, slots, { unicast, priority, syncUniverse })` / `sendSacnSync` / `terminateSacn` / `blackoutSacn`
- `createEnttecSender({ path })`: `open` / `sendFrame` / `blackout` / `close`、`listEnttecPorts`
- `createFrameLimiter(hz)`

## English
DMX-family output parts (no app names): sACN (E1.31 with priority, sync, terminate, unicast/multicast), Art-Net, ENTTEC DMX USB Pro (injected serial port, auto-reconnect) and a frame-rate limiter. Tests use fake sockets and fake serial ports only; nothing is sent to real hardware. Real connections are the app's job, after permission. The app installs `serialport` itself.

## Output パネル / Output panel (@nodebase/ui 0.3.0)
`createEnttecTarget()` / `createSacnTarget()` give targets for the generic `makeOutputPanel(targets)` panel (settings, status, dry-run, send on/off, all-zero). Defaults are dry-run and off. The app calls `target.push(...)` with each frame. / 既定は dry-run・オフ。アプリが各フレームを `push` します。
