// Full screen of a 3D / plan view, UI side: the one menu command ("View ▸ Full screen") that acts on the view the pointer is over (or the only one), and an icon button for a view's toolbar.
// The controller itself is `attachFullscreen` in @nodebase/ui-model. 3D 表示のフルスクリーン: メニューのコマンド 1 つと、ツールバー用のアイコンボタン。
import { useEffect, useState } from "react";
import { activeFullscreen, type FullscreenControl } from "@nodebase/ui-model";
import { IconButton } from "./Controls";
import { registerCommand } from "./commands";
import { tr } from "./i18n";

/** "View ▸ Full screen (3D view)" (key F over the picture): toggles the 3D view the pointer is over, or the only one. An app calls it once. Returns the remover. */
export function registerFullscreenCommand(): () => void {
  return registerCommand({ id: "view.fullscreen", menu: "View", group: 3, ja: "3D 表示をフルスクリーンにする", en: "Full screen (3D view)", enabled: () => !!activeFullscreen()?.supported(), checked: () => !!activeFullscreen()?.on(), run: () => activeFullscreen()?.toggle() });
}
/** An icon button for a view's own toolbar; `control` is what `attachFullscreen` returned (null while the view is not mounted). */
export function FullscreenButton({ control, testId = "view3d-fullscreen" }: { control: FullscreenControl | null; testId?: string }) {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 400); return () => clearInterval(t); }, []);
  const on = !!control?.on();
  return <IconButton pressed={on} disabled={!control?.supported()} testId={testId} icon="⛶" label={on ? tr("フルスクリーンをやめる（Esc）", "Leave full screen (Esc)") : tr("フルスクリーンにする（F）", "Full screen (F)")} onClick={() => control?.toggle()} />;
}
