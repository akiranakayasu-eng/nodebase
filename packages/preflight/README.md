# @nodebase/preflight
[日本語](#日本語) | [English](#english)

## 日本語
動きを実機へ送る前に、ドライランで通し再生して検査し、通過／不通過を返す。アプリ名は入れず、体の記述（`BodyDesc`）と動き（`motion(t)`）はアプリが与える。標準の検査は 4 つ: 関節の限界・速度、部品どうしのぶつかり（粗い形: 球・カプセル・箱）、接地、傾き。検査は `Check` を足せば増やせる。何も送信しない。

```ts
const r = runPreflight({ body, motion: (t) => frameAt(t), duration: 10, dt: 0.05 });
if (!r.pass) show(r.findings); // { t, where, message, value, limit, severity }
```

## English
Replays a motion as a dry run before it is sent to a device and returns pass/fail. App-neutral: the app supplies the body (`BodyDesc`) and the motion (`motion(t)`). Four standard checks: joint limit and speed, part-to-part collision (coarse shapes: sphere, capsule, box), ground contact, tilt. Add more by writing a `Check`. Nothing is ever sent.
