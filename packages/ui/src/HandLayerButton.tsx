// The ON/OFF button of the virtual hand layer, for a 3D view's toolbar (the same switch as the View menu command). Icon only; the hover text says what it does and its state.
import { useSyncExternalStore } from "react";
import { IconButton } from "./Controls";
import { handLayer } from "./handLayer";
import { tr } from "./i18n";

export function HandLayerButton({ testId = "view3d-hands" }: { testId?: string }) {
  const on = useSyncExternalStore(handLayer.subscribe, handLayer.on, handLayer.on);
  return <IconButton pressed={on} testId={testId} icon="✋" label={on ? tr("仮想の手を隠す（表示中）", "Hide the virtual hands (shown)") : tr("仮想の手を出す（非表示。カメラが見た手を 3D に描きます）", "Show the virtual hands (hidden; draws the hands the camera sees in 3D)")} onClick={() => handLayer.toggle()} />;
}
